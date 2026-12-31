import { Rpc } from "@opencode/plugin/rpc"

const projectMetaProps = {
  projectName: { type: "string" },
  projectDirectory: { type: "string" },
}

export const TodoRpc = Rpc.define({
  id: "opencode-todo-flow",
  methods: {
    projects: {
      input: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      output: { type: "object" },
    },
    board: {
      input: {
        type: "object",
        properties: {
          projectId: { type: "string" },
          ...projectMetaProps,
        },
        required: ["projectId"],
        additionalProperties: false,
      },
      output: { type: "object" },
    },
    createTask: {
      input: {
        type: "object",
        properties: {
          projectId: { type: "string" },
          title: { type: "string" },
          description: { type: "string" },
          priority: { type: "string", enum: ["urgent", "high", "medium", "low"] },
          dueDate: { type: "string" },
          status: { type: "string", enum: ["backlog", "in_progress", "review", "rework", "done"] },
          ...projectMetaProps,
        },
        required: ["projectId", "description"],
        additionalProperties: false,
      },
      output: { type: "object" },
    },
    updateTask: {
      input: {
        type: "object",
        properties: {
          projectId: { type: "string" },
          id: { type: "string" },
          title: { type: "string" },
          description: { type: "string" },
          priority: { type: "string", enum: ["urgent", "high", "medium", "low"] },
          dueDate: { type: "string" },
          status: { type: "string", enum: ["backlog", "in_progress", "review", "rework", "done"] },
          ...projectMetaProps,
        },
        required: ["projectId", "id"],
        additionalProperties: false,
      },
      output: { type: "object" },
    },
    deleteTask: {
      input: {
        type: "object",
        properties: {
          projectId: { type: "string" },
          id: { type: "string" },
          ...projectMetaProps,
        },
        required: ["projectId", "id"],
        additionalProperties: false,
      },
      output: { type: "object" },
    },
    addSubtask: {
      input: {
        type: "object",
        properties: {
          projectId: { type: "string" },
          taskId: { type: "string" },
          title: { type: "string" },
          kind: { type: "string", enum: ["task", "fix"] },
          ...projectMetaProps,
        },
        required: ["projectId", "taskId", "title"],
        additionalProperties: false,
      },
      output: { type: "object" },
    },
    updateSubtask: {
      input: {
        type: "object",
        properties: {
          projectId: { type: "string" },
          taskId: { type: "string" },
          subtaskId: { type: "string" },
          title: { type: "string" },
          kind: { type: "string", enum: ["task", "fix"] },
          status: { type: "string", enum: ["backlog", "in_progress", "done"] },
          ...projectMetaProps,
        },
        required: ["projectId", "taskId", "subtaskId"],
        additionalProperties: false,
      },
      output: { type: "object" },
    },
    deleteSubtask: {
      input: {
        type: "object",
        properties: {
          projectId: { type: "string" },
          taskId: { type: "string" },
          subtaskId: { type: "string" },
          ...projectMetaProps,
        },
        required: ["projectId", "taskId", "subtaskId"],
        additionalProperties: false,
      },
      output: { type: "object" },
    },
    requestChanges: {
      input: {
        type: "object",
        properties: {
          projectId: { type: "string" },
          taskId: { type: "string" },
          fixes: { type: "array", items: { type: "string" } },
          ...projectMetaProps,
        },
        required: ["projectId", "taskId", "fixes"],
        additionalProperties: false,
      },
      output: { type: "object" },
    },
  },
  events: {
    changed: {
      schema: {
        type: "object",
        properties: {
          projectId: { type: "string" },
        },
        required: ["projectId"],
        additionalProperties: false,
      },
    },
  },
})
