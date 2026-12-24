import { GoogleTask, GoogleTaskList } from '../types/tasks';

const TASKS_API_BASE = 'https://tasks.googleapis.com/tasks/v1';

export class TaskApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'TaskApiError';
    this.status = status;
  }
}

async function apiFetch<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let message = `Erro na API do Google Tasks (${response.status})`;
    try {
      const errBody = await response.json();
      if (errBody?.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // Ignore JSON parse failure
    }
    throw new TaskApiError(message, response.status);
  }

  return response.json() as Promise<T>;
}

export async function fetchTaskLists(accessToken: string): Promise<GoogleTaskList[]> {
  const data = await apiFetch<{ items?: GoogleTaskList[] }>(
    `${TASKS_API_BASE}/users/@me/lists?maxResults=50`,
    accessToken
  );
  return data.items ?? [];
}

export async function fetchTasks(accessToken: string, taskListId: string): Promise<GoogleTask[]> {
  const params = new URLSearchParams({
    showCompleted: 'true',
    showHidden: 'true',
    maxResults: '100',
  });
  const data = await apiFetch<{ items?: GoogleTask[] }>(
    `${TASKS_API_BASE}/lists/${encodeURIComponent(taskListId)}/tasks?${params.toString()}`,
    accessToken
  );

  // Keep top-level and subtasks with non-empty titles
  return (data.items ?? []).filter((t) => Boolean(t.title?.trim()));
}

export async function completeGoogleTask(
  accessToken: string,
  taskListId: string,
  taskId: string
): Promise<GoogleTask> {
  const nowIso = new Date().toISOString();
  return apiFetch<GoogleTask>(
    `${TASKS_API_BASE}/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'completed',
        completed: nowIso,
      }),
    }
  );
}

export async function createGoogleTask(
  accessToken: string,
  taskListId: string,
  payload: { title: string; notes?: string; due?: string }
): Promise<GoogleTask> {
  const body: Record<string, string> = {
    title: payload.title.trim(),
  };
  if (payload.notes?.trim()) {
    body.notes = payload.notes.trim();
  }
  if (payload.due) {
    // Google Tasks expects RFC 3339 midnight UTC date string
    body.due = `${payload.due}T00:00:00.000Z`;
  }

  return apiFetch<GoogleTask>(
    `${TASKS_API_BASE}/lists/${encodeURIComponent(taskListId)}/tasks`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}
