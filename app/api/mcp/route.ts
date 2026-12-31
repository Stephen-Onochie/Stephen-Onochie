import { sameSecret } from '@/lib/auth/cron'
import { createMcpHandler } from 'mcp-handler'
import { z } from 'zod'
import * as hevy from '@/lib/hevy/client'
import { loadAgenda } from '@/lib/agenda/load'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  adminAddTask,
  adminCompleteTask,
  adminListTasks,
  adminUpdateTask,
  adminSearchTasks,
  adminListProjects,
  todoUserId,
} from '@/lib/todo/admin'
import { adminListOutfits, adminListWardrobe } from '@/lib/stylemate/admin'
import { adminAddAssignments, adminListAssignments, adminListCourses, adminUpdateAssignment } from '@/lib/study/admin'
import { CATEGORY_VALUES } from '@/lib/stylemate/constants'

export const dynamic = 'force-dynamic'

const setSchema = z.object({
  type: z.enum(['warmup', 'normal', 'failure', 'dropset']).default('normal'),
  weight_kg: z.number().nullable().optional(),
  reps: z.number().int().nullable().optional(),
  distance_meters: z.number().int().nullable().optional(),
  duration_seconds: z.number().int().nullable().optional(),
  custom_metric: z.number().nullable().optional(),
})

const exerciseSchema = z.object({
  exercise_template_id: z.string().describe('Hevy exercise template ID, e.g. from search_exercise_templates'),
  superset_id: z.number().int().nullable().optional(),
  rest_seconds: z.number().int().nullable().optional(),
  notes: z.string().nullable().optional(),
  sets: z.array(setSchema),
})

function json(data: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data) }] }
}

function jsonError(error: unknown) {
  const text =
    error instanceof Error
      ? error.message
      : error && typeof error === 'object'
        ? JSON.stringify(error)
        : String(error)
  return {
    content: [{ type: 'text' as const, text }],
    isError: true,
  }
}

const handler = createMcpHandler(
  server => {
    server.registerTool(
      'get_workouts',
      {
        title: 'Get Workouts',
        description: "Get a paginated list of the user's logged Hevy workouts, most recent first.",
        inputSchema: {
          page: z.number().int().min(1).default(1),
          pageSize: z.number().int().min(1).max(10).default(5),
        },
      },
      async ({ page, pageSize }) => {
        try {
          return json(await hevy.getWorkouts(page, pageSize))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'get_workout',
      {
        title: 'Get Workout',
        description: 'Get a single Hevy workout by its ID.',
        inputSchema: { workout_id: z.string() },
      },
      async ({ workout_id }) => {
        try {
          return json(await hevy.getWorkout(workout_id))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'get_workout_count',
      {
        title: 'Get Workout Count',
        description: 'Get the total number of workouts logged on the account.',
        inputSchema: {},
      },
      async () => {
        try {
          return json(await hevy.getWorkoutCount())
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'get_routines',
      {
        title: 'Get Routines',
        description: 'Get a paginated list of saved Hevy routines.',
        inputSchema: {
          page: z.number().int().min(1).default(1),
          pageSize: z.number().int().min(1).max(10).default(5),
        },
      },
      async ({ page, pageSize }) => {
        try {
          return json(await hevy.getRoutines(page, pageSize))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'get_routine',
      {
        title: 'Get Routine',
        description: 'Get a single Hevy routine by its ID.',
        inputSchema: { routine_id: z.string() },
      },
      async ({ routine_id }) => {
        try {
          return json(await hevy.getRoutine(routine_id))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'create_routine',
      {
        title: 'Create Routine',
        description:
          'Create a new Hevy routine. Look up exercise_template_id values with search_exercise_templates first.',
        inputSchema: {
          title: z.string(),
          folder_id: z.number().int().nullable().optional().describe('Pass null for the default "My Routines" folder'),
          notes: z.string().optional(),
          exercises: z.array(exerciseSchema),
        },
      },
      async ({ title, folder_id, notes, exercises }) => {
        try {
          return json(await hevy.createRoutine({ title, folder_id: folder_id ?? null, notes, exercises }))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'update_routine',
      {
        title: 'Update Routine',
        description: 'Replace the title, notes, and exercises of an existing Hevy routine.',
        inputSchema: {
          routine_id: z.string(),
          title: z.string(),
          notes: z.string().optional(),
          exercises: z.array(exerciseSchema),
        },
      },
      async ({ routine_id, title, notes, exercises }) => {
        try {
          return json(await hevy.updateRoutine(routine_id, { title, notes, exercises }))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'get_routine_folders',
      {
        title: 'Get Routine Folders',
        description: 'Get a paginated list of routine folders on the account.',
        inputSchema: {
          page: z.number().int().min(1).default(1),
          pageSize: z.number().int().min(1).max(10).default(10),
        },
      },
      async ({ page, pageSize }) => {
        try {
          return json(await hevy.getRoutineFolders(page, pageSize))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'create_routine_folder',
      {
        title: 'Create Routine Folder',
        description: 'Create a new routine folder.',
        inputSchema: { title: z.string() },
      },
      async ({ title }) => {
        try {
          return json(await hevy.createRoutineFolder(title))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'search_exercise_templates',
      {
        title: 'Search Exercise Templates',
        description:
          'Search Hevy exercise templates by title substring (case-insensitive) to find exercise_template_id values for building routines.',
        inputSchema: {
          query: z.string(),
          limit: z.number().int().min(1).max(50).default(20),
        },
      },
      async ({ query, limit }) => {
        try {
          return json(await hevy.searchExerciseTemplates(query, limit))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    // --- Todo module tools -------------------------------------------------
    server.registerTool(
      'task_add',
      {
        title: 'Add Task',
        description:
          "Create a task in Stephen's Todo module. Optionally set a due date (ISO 8601), priority (1=P1 highest … 3=P3), a project (name or id), tags, and an RRULE recurrence (e.g. 'FREQ=DAILY').",
        inputSchema: {
          title: z.string(),
          due: z.string().nullable().optional().describe('ISO 8601 datetime'),
          priority: z.number().int().min(0).max(3).optional(),
          project: z.string().optional().describe('Project name or id'),
          tags: z.array(z.string()).optional(),
          recurrence: z.string().optional().describe('RFC 5545 RRULE, e.g. FREQ=WEEKLY;BYDAY=SU'),
        },
      },
      async ({ title, due, priority, project, tags, recurrence }) => {
        try {
          return json(await adminAddTask(createAdminClient(), { title, due, priority, project, tags, recurrence }))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'task_complete',
      {
        title: 'Complete Task',
        description:
          'Mark a task done by its id, or by a fuzzy title match when no id is known. Recurring tasks spawn their next occurrence automatically.',
        inputSchema: {
          task_id: z.string().optional(),
          title: z.string().optional().describe('Fuzzy title to match if task_id is unknown'),
        },
      },
      async ({ task_id, title }) => {
        try {
          return json(await adminCompleteTask(createAdminClient(), { task_id, title }))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'task_list',
      {
        title: 'List Tasks',
        description:
          "List tasks with optional filters: bucket (today = due today or overdue, inbox = no project and no date), project (name or id), status (todo|done), and due_before (ISO 8601).",
        inputSchema: {
          bucket: z.enum(['today', 'inbox']).optional(),
          project: z.string().optional(),
          status: z.enum(['todo', 'done']).optional(),
          due_before: z.string().optional(),
          limit: z.number().int().min(1).max(100).default(50),
        },
      },
      async ({ bucket, project, status, due_before, limit }) => {
        try {
          return json(await adminListTasks(createAdminClient(), { bucket, project, status, due_before, limit }))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'task_update',
      {
        title: 'Update Task',
        description: 'Update fields on an existing task by id (title, notes, due, priority, pinned, project, completed).',
        inputSchema: {
          task_id: z.string(),
          title: z.string().optional(),
          notes: z.string().nullable().optional(),
          due: z.string().nullable().optional(),
          priority: z.number().int().min(0).max(3).optional(),
          pinned: z.boolean().optional(),
          project: z.string().optional(),
          completed: z.boolean().optional(),
        },
      },
      async (input) => {
        try {
          return json(await adminUpdateTask(createAdminClient(), input))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'task_search',
      {
        title: 'Search Tasks',
        description: 'Full-text search tasks by title substring (case-insensitive).',
        inputSchema: { query: z.string() },
      },
      async ({ query }) => {
        try {
          return json(await adminSearchTasks(createAdminClient(), query))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'project_list',
      {
        title: 'List Projects',
        description: "List the Todo module's projects (lists), with their module links.",
        inputSchema: {},
      },
      async () => {
        try {
          return json(await adminListProjects(createAdminClient()))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'agenda_today',
      {
        title: "Get Today's Agenda",
        description:
          "What Stephen's other mini apps need from him today: exams opening soon, school assignments due or planned for today, unfinished study objectives, internship follow-ups, interviews and closing applications, DECA dates, live routines, expiring bubbles, and the compute node if it is offline. Complements task_list (bucket: today), which holds his own tasks. `urgent` items are for today.",
        inputSchema: {},
      },
      async () => {
        try {
          return json(await loadAgenda(createAdminClient(), todoUserId()))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    // --- Study (school) tools ------------------------------------------------
    const kindEnum = z.enum(['quiz', 'exam', 'homework', 'project', 'reading', 'task', 'other'])
    server.registerTool(
      'study_courses',
      {
        title: 'List School Courses',
        description:
          "Stephen's courses and orgs in the Study app: slug (used by every other study tool), code, grading groups and letter scale, rules, and ai_policy. ai_policy 'none' means the course bans AI: never write summaries, notes, practice questions or answers for it; only dates and task names.",
        inputSchema: {},
      },
      async () => {
        try {
          return json(await adminListCourses(createAdminClient()))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'study_assignments_list',
      {
        title: 'List School Assignments',
        description:
          'Assignments in the Study app. due_at is the hard deadline, target_date the day Stephen plans to do it, opens_at when it becomes available. Defaults to open items.',
        inputSchema: {
          course: z.string().optional().describe('Course slug from study_courses'),
          status: z.enum(['open', 'done', 'all']).default('open'),
          due_before: z.string().optional().describe('ISO 8601 datetime'),
        },
      },
      async ({ course, status, due_before }) => {
        try {
          return json(await adminListAssignments(createAdminClient(), { course, status, due_before }))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'study_assignments_add',
      {
        title: 'Add School Assignments',
        description:
          'Add one or more assignments to a course in the Study app, e.g. every item from a syllabus. Times are ISO 8601 with offset (Eastern). grade_group must be a key from the course grading groups. Check study_assignments_list first so nothing is added twice.',
        inputSchema: {
          items: z
            .array(
              z.object({
                course: z.string().describe('Course slug'),
                title: z.string(),
                kind: kindEnum.optional(),
                grade_group: z.string().nullable().optional(),
                opens_at: z.string().nullable().optional(),
                due_at: z.string().nullable().optional().describe('Hard deadline'),
                target_date: z.string().nullable().optional().describe('YYYY-MM-DD planned day'),
                points_possible: z.number().nullable().optional(),
                minutes: z.number().int().nullable().optional(),
                notes: z.string().nullable().optional(),
                link: z.string().nullable().optional(),
              })
            )
            .min(1)
            .max(100),
        },
      },
      async ({ items }) => {
        try {
          return json(await adminAddAssignments(createAdminClient(), items))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'study_assignment_update',
      {
        title: 'Update School Assignment',
        description:
          "Change one assignment by id: mark it done (status 'done') and log points_earned, move its target_date, or fix its dates or notes. Setting status keeps done_at in step.",
        inputSchema: {
          id: z.string(),
          status: z.enum(['todo', 'in_progress', 'done', 'skipped']).optional(),
          points_earned: z.number().nullable().optional(),
          points_possible: z.number().nullable().optional(),
          title: z.string().optional(),
          opens_at: z.string().nullable().optional(),
          due_at: z.string().nullable().optional(),
          target_date: z.string().nullable().optional(),
          notes: z.string().nullable().optional(),
        },
      },
      async ({ id, ...patch }) => {
        try {
          const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined))
          return json(await adminUpdateAssignment(createAdminClient(), id, clean))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'stylemate_wardrobe',
      {
        title: 'Get StyleMate Wardrobe',
        description:
          "List the clothing in Stephen's StyleMate closet with tags (category, colors, material, formality/warmth 1-5, seasons, occasions, comfortable temp range °F, wear history). Standing rules when suggesting outfits: never repeat a T-shirt (is_tee) within one plan; a sweater (is_sweater) is worn alone with no other top or outerwear; every outfit includes exactly one pair of glasses (all eyewear is prescription; sunglasses only for clear daytime outdoor looks). Items on the way from online orders are excluded unless include_incoming is set.",
        inputSchema: {
          category: z.enum(CATEGORY_VALUES).optional(),
          search: z.string().optional().describe('Case-insensitive match on name, type, color, brand, material, tags'),
          include_incoming: z.boolean().optional().describe('Include ordered items not yet delivered'),
          include_images: z.boolean().optional().describe('Add a 6-hour signed image URL per item'),
        },
      },
      async filter => {
        try {
          return json(await adminListWardrobe(createAdminClient(), filter))
        } catch (e) {
          return jsonError(e)
        }
      }
    )

    server.registerTool(
      'stylemate_outfits',
      {
        title: 'Get StyleMate Outfits',
        description:
          "Get Stephen's planned StyleMate outfits for a date range (YYYY-MM-DD, Eastern; defaults to today through 7 days out), or set library=true for every saved outfit. Each outfit lists its pieces by wardrobe item id and name.",
        inputSchema: {
          from: z.string().optional().describe('YYYY-MM-DD'),
          to: z.string().optional().describe('YYYY-MM-DD'),
          library: z.boolean().optional(),
        },
      },
      async filter => {
        try {
          return json(await adminListOutfits(createAdminClient(), filter))
        } catch (e) {
          return jsonError(e)
        }
      }
    )
  },
  {},
  { basePath: '/api', maxDuration: 60, disableSse: true }
)

function authorized(req: Request) {
  const secret = process.env.MCP_HEVY_SECRET
  if (!secret) return false
  return (
    sameSecret(req.headers.get('authorization'), `Bearer ${secret}`) ||
    sameSecret(new URL(req.url).searchParams.get('key'), secret)
  )
}

async function withAuth(req: Request) {
  if (!authorized(req)) {
    return new Response('Not found', { status: 404 })
  }
  return handler(req)
}

export { withAuth as GET, withAuth as POST, withAuth as DELETE }
