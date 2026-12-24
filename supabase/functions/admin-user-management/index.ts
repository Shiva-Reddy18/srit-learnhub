import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabaseUrl = Deno.env.get('SUPABASE_URL')!
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const appUrl = Deno.env.get('APP_URL')?.trim()
const resendKey = Deno.env.get('RESEND_API_KEY')!
const fromEmail = Deno.env.get('INVITE_FROM_EMAIL')!
const adminClient = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } })
const localOrigin = 'http://localhost:5173'
function configuredOrigin(value: string | undefined) {
  if (!value) return null
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.origin : null
  } catch {
    return null
  }
}
const allowedOrigins = new Set([localOrigin, configuredOrigin(appUrl)].filter((origin): origin is string => Boolean(origin)))
function requestOrigin(request: Request) {
  const origin = request.headers.get('Origin')
  if (!origin) return null
  try {
    const parsed = new URL(origin)
    if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || parsed.origin !== origin) return null
    return allowedOrigins.has(origin) ? origin : null
  } catch {
    return null
  }
}
function corsHeaders(request: Request) {
  const origin = requestOrigin(request)
  return {
    ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}),
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    'Content-Type': 'application/json',
    Vary: 'Origin',
  }
}
function originAllowed(request: Request) {
  return !request.headers.has('Origin') || requestOrigin(request) !== null
}
const respond = (request: Request, status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers: corsHeaders(request) })
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)

function safeErrorFields(error: unknown) {
  if (!(error instanceof Error)) return { error_type: typeof error === 'object' && error !== null ? 'UnknownObjectError' : 'UnknownError' }
  const detail = error as Error & { code?: unknown; status?: unknown; statusCode?: unknown }
  const fields: Record<string, unknown> = { error_type: detail.name || 'Error' }
  if (typeof detail.code === 'string' && /^[A-Za-z0-9_.-]{1,80}$/.test(detail.code)) fields.error_code = detail.code
  const status = typeof detail.status === 'number' ? detail.status : detail.statusCode
  if (typeof status === 'number' && Number.isInteger(status)) fields.error_status = status
  return fields
}
function logProvisioning(requestId: string, event: string, fields: Record<string, unknown> = {}) {
  console.log(JSON.stringify({ component: 'admin-user-management', request_id: requestId, event, ...fields }))
}
async function tracked<T>(requestId: string, operation: string, action: () => Promise<T> | PromiseLike<T>): Promise<T> {
  const started = Date.now()
  logProvisioning(requestId, `${operation}_started`)
  try {
    const result = await action()
    logProvisioning(requestId, `${operation}_completed`, { duration_ms: Date.now() - started })
    return result
  } catch (error) {
    logProvisioning(requestId, `${operation}_exception`, { duration_ms: Date.now() - started, ...safeErrorFields(error) })
    throw error
  }
}

async function cleanupProvisionedUser(request: Request, requestId: string, userId: string, reason: string) {
  logProvisioning(requestId, 'cleanup_started')
  try {
    const { error } = await tracked(requestId, 'cleanup_auth_delete', () => adminClient.auth.admin.deleteUser(userId))
    if (error) {
      logProvisioning(requestId, 'cleanup_failed', safeErrorFields(error))
      return respond(request, 500, { error: `${reason} Cleanup also failed. Remove the created Auth user and profile manually, then retry.`, requestId })
    }
    logProvisioning(requestId, 'cleanup_completed')
    return respond(request, 502, { error: `${reason} The created Auth user and profile were removed. Check the email and Auth configuration, then retry.`, requestId })
  } catch (cleanupError) {
    logProvisioning(requestId, 'cleanup_failed', safeErrorFields(cleanupError))
    return respond(request, 500, { error: `${reason} Cleanup also failed. Remove the created Auth user and profile manually, then retry.`, requestId })
  }
}

Deno.serve(async (request) => {
  const requestId = crypto.randomUUID()
  try {
  if (!originAllowed(request)) return respond(request, 403, { error: 'This origin is not allowed.' })
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request) })
  if (request.method !== 'POST') return respond(request, 405, { error: 'Method not allowed.' })
  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return respond(request, 401, { error: 'Authentication required.' })
  const { data: authResult, error: authError } = await tracked(requestId, 'caller_token_verification', () => adminClient.auth.getUser(token))
  if (authError || !authResult.user) {
    logProvisioning(requestId, 'caller_token_rejected', authError ? safeErrorFields(authError) : { reason: 'missing_user' })
    return respond(request, 401, { error: 'Your session is invalid. Please log in again.' })
  }
  const callerId = authResult.user.id
  const { data: caller, error: callerError } = await tracked(requestId, 'caller_profile_lookup', () => adminClient.from('profiles').select('role,is_active,faculty_verified,department_id').eq('id', callerId).maybeSingle())
  if (callerError || !caller || !caller.is_active || !['admin', 'hod'].includes(caller.role)) {
    logProvisioning(requestId, 'caller_authorization_rejected', callerError ? safeErrorFields(callerError) : { reason: 'profile_missing_inactive_or_unauthorized' })
    return respond(request, 403, { error: 'An active Super Admin or HOD account is required.' })
  }
  const isSuperAdmin = caller.role === 'admin'
  const isHod = caller.role === 'hod'
  if (isHod && (!caller.department_id || !caller.faculty_verified)) return respond(request, 403, { error: 'A verified HOD account with a department assignment is required.' })

  let payload: Record<string, unknown>
  try { payload = await request.json() } catch { return respond(request, 400, { error: 'Request body must be valid JSON.' }) }

  if (payload.action === 'set_active') {
    const userId = typeof payload.userId === 'string' ? payload.userId : ''
    const active = payload.active
    if (!userId || typeof active !== 'boolean' || userId === callerId) return respond(request, 400, { error: 'A different user and valid active state are required.' })
    const { data: target, error: targetError } = await tracked(requestId, 'target_profile_lookup', () => adminClient.from('profiles').select('role,department_id').eq('id', userId).maybeSingle())
    if (targetError || !target) {
      if (targetError) logProvisioning(requestId, 'target_profile_lookup_failed', safeErrorFields(targetError))
      return respond(request, 404, { error: 'User account not found.' })
    }
    if (target.role === 'admin') return respond(request, 403, { error: 'Admin accounts cannot be activated or deactivated from User Management.' })
    if (isHod && (target.role !== 'student' || target.department_id !== caller.department_id)) return respond(request, 403, { error: 'HODs can manage only Student accounts in their own department.' })
    const { error: authUpdateError } = await tracked(requestId, 'auth_status_update', () => adminClient.auth.admin.updateUserById(userId, { ban_duration: active ? 'none' : '876000h' }))
    if (authUpdateError) {
      logProvisioning(requestId, 'auth_status_update_failed', safeErrorFields(authUpdateError))
      return respond(request, 400, { error: authUpdateError.message })
    }
    const { error: profileUpdateError } = await tracked(requestId, 'profile_status_update', () => adminClient.from('profiles').update({ is_active: active }).eq('id', userId))
    if (profileUpdateError) {
      logProvisioning(requestId, 'profile_status_update_failed', safeErrorFields(profileUpdateError))
      const { error: rollbackError } = await tracked(requestId, 'auth_status_rollback', () => adminClient.auth.admin.updateUserById(userId, { ban_duration: active ? '876000h' : 'none' }))
      if (rollbackError) logProvisioning(requestId, 'auth_status_rollback_failed', safeErrorFields(rollbackError))
      return respond(request, 500, { error: 'The Auth account state could not be synchronized with its profile.' })
    }
    return respond(request, 200, { ok: true, userId, active })
  }

  if (payload.action === 'create_hod_student') {
    if (!isHod || !caller.is_active || !caller.faculty_verified || !caller.department_id) return respond(request, 403, { error: 'Only an active, verified HOD with a department can create Students.' })
    const submittedRoll = typeof payload.rollNumber === 'string' ? payload.rollNumber.trim() : ''
    const rollNumber = submittedRoll.toUpperCase()
    if (!/^[A-Z0-9]{5,20}$/.test(rollNumber)) return respond(request, 400, { error: 'Enter a valid roll number using 5 to 20 letters or numbers.' })
    const email = `${rollNumber.toLowerCase()}@srit.ac.in`
    const password = rollNumber.toLowerCase()
    const departmentId = caller.department_id
    const { data: department, error: departmentError } = await tracked(requestId, 'hod_department_lookup', () => adminClient.from('departments').select('id,name,is_active').eq('id', departmentId).maybeSingle())
    if (departmentError || !department || !department.is_active) {
      logProvisioning(requestId, 'hod_department_rejected', departmentError ? safeErrorFields(departmentError) : { reason: 'missing_or_inactive' })
      return respond(request, 403, { error: 'Your assigned department is unavailable or inactive.' })
    }
    const { data: duplicateRoll, error: duplicateRollError } = await tracked(requestId, 'hod_roll_duplicate_check', () => adminClient.from('profiles').select('id').eq('roll_number', rollNumber).maybeSingle())
    if (duplicateRollError) {
      logProvisioning(requestId, 'hod_roll_duplicate_check_failed', safeErrorFields(duplicateRollError))
      return respond(request, 500, { error: 'Could not verify whether that roll number is already assigned.' })
    }
    if (duplicateRoll) return respond(request, 409, { error: 'That roll number is already assigned to an account.' })
    const { data: duplicateEmail, error: duplicateEmailError } = await tracked(requestId, 'hod_email_duplicate_check', () => adminClient.from('profiles').select('id').eq('email', email).maybeSingle())
    if (duplicateEmailError) {
      logProvisioning(requestId, 'hod_email_duplicate_check_failed', safeErrorFields(duplicateEmailError))
      return respond(request, 500, { error: 'Could not verify whether that email is already assigned.' })
    }
    if (duplicateEmail) return respond(request, 409, { error: 'An account with the generated email already exists.' })
    logProvisioning(requestId, 'hod_student_provisioning_started', { role: 'student' })
    const { data: created, error: createError } = await tracked(requestId, 'hod_auth_user_create', () => adminClient.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: rollNumber, role: 'student', roll_number: rollNumber, department_id: department.id, department: department.name }, app_metadata: { srit_provisioned_by: 'admin-management' } }))
    if (createError || !created?.user) {
      logProvisioning(requestId, 'hod_auth_user_create_failed', createError ? safeErrorFields(createError) : { error_type: 'MissingCreatedUser' })
      if (/already|registered|duplicate/i.test(createError?.message ?? '')) return respond(request, 409, { error: 'An account with the generated email or roll number already exists.' })
      return respond(request, 400, { error: 'Could not create the Student account.' })
    }
    try {
      const { data: profile, error: verifyError } = await tracked(requestId, 'hod_profile_verification', () => adminClient.from('profiles').select('id,role,department_id,roll_number,email').eq('id', created.user.id).maybeSingle())
      if (verifyError || !profile || profile.role !== 'student' || profile.department_id !== department.id || profile.roll_number !== rollNumber || profile.email?.toLowerCase() !== email) {
        logProvisioning(requestId, 'hod_profile_verification_failed', { query_error: Boolean(verifyError), profile_found: Boolean(profile), role_matches: profile?.role === 'student', department_matches: profile?.department_id === department.id, roll_matches: profile?.roll_number === rollNumber, email_matches: profile?.email?.toLowerCase() === email })
        return await cleanupProvisionedUser(request, requestId, created.user.id, 'The Student profile was not created correctly.')
      }
    } catch (verificationError) {
      logProvisioning(requestId, 'hod_profile_verification_exception', safeErrorFields(verificationError))
      return await cleanupProvisionedUser(request, requestId, created.user.id, 'The Student profile could not be verified.')
    }
    logProvisioning(requestId, 'hod_student_provisioning_completed', { role: 'student' })
    return respond(request, 201, { ok: true, user: { id: created.user.id, email, role: 'student' } })
  }

  if (payload.action !== 'create_user') return respond(request, 400, { error: 'Unsupported account operation.' })
  const role = payload.role
  const fullName = typeof payload.fullName === 'string' ? payload.fullName.trim() : ''
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : ''
  const rollNumber = typeof payload.rollNumber === 'string' ? payload.rollNumber.trim() : ''
  const facultyId = typeof payload.facultyId === 'string' ? payload.facultyId.trim() : ''
  const branch = typeof payload.branch === 'string' ? payload.branch.trim() : ''
  const academicYear = typeof payload.academicYear === 'string' ? payload.academicYear.trim() : ''
  const semester = typeof payload.semester === 'string' ? payload.semester.trim() : ''
  const requestedDepartmentId = typeof payload.departmentId === 'string' ? payload.departmentId.trim() : ''
  if (isHod && role !== 'student') return respond(request, 403, { error: 'HODs can create Student accounts only.' })
  if (!isSuperAdmin && !isHod) return respond(request, 403, { error: 'Account creation is not permitted.' })
  if (!['student', 'faculty', 'coordinator', 'hod'].includes(String(role))) return respond(request, 400, { error: 'Choose Student, Faculty, Course Coordinator, or HOD.' })
  if (fullName.length < 2 || fullName.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return respond(request, 400, { error: 'Enter a valid full name and email address.' })
  if (role === 'student' && (!rollNumber || !branch || !academicYear || !semester)) return respond(request, 400, { error: 'Student roll number, branch, academic year, and semester are required.' })
  if (role !== 'student' && !facultyId) return respond(request, 400, { error: 'Faculty ID is required.' })
  // HOD department authority always comes from the authenticated profile.
  const departmentId = isHod ? caller.department_id : requestedDepartmentId
  if (!departmentId) return respond(request, 400, { error: 'Select a department.' })
  const { data: department, error: departmentError } = await tracked(requestId, 'department_lookup', () => adminClient.from('departments').select('id,name,is_active').eq('id', departmentId).maybeSingle())
  if (departmentError) {
    logProvisioning(requestId, 'department_lookup_failed', safeErrorFields(departmentError))
    return respond(request, 500, { error: 'Could not verify the selected department.' })
  }
  if (!department || !department.is_active) return respond(request, 400, { error: 'The selected department is unavailable or inactive.' })
  if (role === 'student') {
    const { data: duplicate, error: duplicateError } = await tracked(requestId, 'student_id_check', () => adminClient.from('profiles').select('id').eq('roll_number', rollNumber).maybeSingle())
    if (duplicateError) {
      logProvisioning(requestId, 'student_id_check_failed', safeErrorFields(duplicateError))
      return respond(request, 500, { error: 'Could not verify whether that roll number is already assigned.' })
    }
    if (duplicate) return respond(request, 409, { error: 'That roll number is already assigned to an account.' })
  } else {
    const { data: duplicate, error: duplicateError } = await tracked(requestId, 'faculty_id_check', () => adminClient.from('profiles').select('id').eq('faculty_id', facultyId).maybeSingle())
    if (duplicateError) {
      logProvisioning(requestId, 'faculty_id_check_failed', safeErrorFields(duplicateError))
      return respond(request, 500, { error: 'Could not verify whether that faculty ID is already assigned.' })
    }
    if (duplicate) return respond(request, 409, { error: 'That faculty ID is already assigned to an account.' })
  }

  const userMetadata = { full_name: fullName, role, department_id: department.id, department: department.name, ...(role === 'student' ? { roll_number: rollNumber, branch, academic_year: academicYear, semester } : { faculty_id: facultyId }) }
  logProvisioning(requestId, 'provisioning_started', { role })
  const { data: created, error: createError } = await tracked(requestId, 'auth_user_create', () => adminClient.auth.admin.createUser({ email, email_confirm: true, user_metadata: userMetadata, app_metadata: { srit_provisioned_by: 'admin-management' } }))
  if (createError || !created?.user) {
    logProvisioning(requestId, 'auth_user_create_failed', createError ? safeErrorFields(createError) : { error_type: 'MissingCreatedUser' })
    const detail = createError?.message ?? 'Could not create the account.'
    if (/already|registered|duplicate/i.test(detail)) return respond(request, 409, { error: 'An account with this email or institutional identifier already exists.' })
    return respond(request, 400, { error: 'Could not create the account. Check the Edge Function logs for the request ID.' })
  }

  let createdProfile: { id: string; role: string; department_id: string | null } | null = null
  let profileError: unknown = null
  try {
    const result = await tracked(requestId, 'profile_verification', () => adminClient.from('profiles').select('id,role,department_id').eq('id', created.user.id).maybeSingle())
    createdProfile = result.data
    profileError = result.error
  } catch (verificationException) {
    logProvisioning(requestId, 'profile_verification_failed', safeErrorFields(verificationException))
    return await cleanupProvisionedUser(request, requestId, created.user.id, 'The created account profile could not be verified.')
  }
  if (profileError || !createdProfile || createdProfile.role !== role || createdProfile.department_id !== department.id) {
    logProvisioning(requestId, 'profile_verification_failed', { query_error: Boolean(profileError), profile_found: Boolean(createdProfile), role_matches: createdProfile?.role === role, department_matches: createdProfile?.department_id === department.id })
    return await cleanupProvisionedUser(request, requestId, created.user.id, 'The Auth account was created, but its expected role or department profile was not created correctly.')
  }

  let actionLink: string
  try {
    const { data: linkResult, error: linkError } = await tracked(requestId, 'setup_link_generation', () => adminClient.auth.admin.generateLink({ type: 'recovery', email, options: { redirectTo: `${appUrl}/auth/set-password` } }))
    if (linkError || !linkResult.properties.action_link) {
      logProvisioning(requestId, 'setup_link_generation_failed', linkError ? safeErrorFields(linkError) : { error_type: 'MissingActionLink' })
      return await cleanupProvisionedUser(request, requestId, created.user.id, 'The account setup link could not be prepared.')
    }
    actionLink = linkResult.properties.action_link
  } catch (linkException) {
    logProvisioning(requestId, 'setup_link_generation_failed', safeErrorFields(linkException))
    return await cleanupProvisionedUser(request, requestId, created.user.id, 'The account setup link could not be prepared.')
  }
  try {
    const emailResponse = await tracked(requestId, 'email_delivery', () => fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: fromEmail,
        to: [email],
        subject: 'Set up your SRIT LearnHub account',
        html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172033"><h2>Welcome to SRIT LearnHub</h2><p>Hello ${escapeHtml(fullName)},</p><p>Your ${role === 'coordinator' ? 'Course Coordinator' : role === 'hod' ? 'HOD' : role} account was created by ${isHod ? 'your HOD' : 'your Super Admin'}. Use the button below to set a password. This link is single-use and expires according to your Supabase Auth settings.</p><p style="margin:28px 0"><a href="${escapeHtml(actionLink)}" style="background:#4f46e5;color:white;padding:12px 18px;border-radius:8px;text-decoration:none">Set up account</a></p><p>If you did not expect this account, contact your SRIT administrator.</p></div>`,
      }),
    }))
    if (!emailResponse.ok) {
      logProvisioning(requestId, 'email_delivery_rejected', { provider_status: emailResponse.status })
      return await cleanupProvisionedUser(request, requestId, created.user.id, `The setup email provider returned HTTP ${emailResponse.status}.`)
    }
  } catch (emailException) {
    logProvisioning(requestId, 'email_delivery_failed', safeErrorFields(emailException))
    return await cleanupProvisionedUser(request, requestId, created.user.id, 'The setup email request failed.')
  }
  logProvisioning(requestId, 'provisioning_completed', { role })
  return respond(request, 201, { ok: true, user: { id: created.user.id, email, role } })
  } catch (error) {
    logProvisioning(requestId, 'request_unhandled_exception', { method: request.method, ...safeErrorFields(error) })
    return respond(request, 500, { error: 'The account operation failed unexpectedly. Check the Edge Function logs using the request ID.', requestId })
  }
})
