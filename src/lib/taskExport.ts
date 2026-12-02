import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { completionDays, effectiveGroup } from "@/lib/analytics";
import { isTaskImportant, stripImportantPrefix } from "@/lib/taskUtils";

export type ExportTask = Tables<"daily_tasks">;
export const TASK_EXPORT_PAGE_SIZE = 1000;

// Keep every stored field alongside derived analytics fields for local imports.
export const TASK_EXPORT_COLUMNS = [
  "id", "user_id", "task_text", "raw_task_text", "is_important", "status",
  "completed", "section", "group", "group_title", "analytics_group",
  "task_date", "created_at", "completion_days",
] as const;

const csvCell = (value: string | number | boolean | null) =>
  `"${String(value ?? "").replace(/"/g, '""')}"`;

export function tasksToCsv(tasks: ExportTask[]): string {
  const rows = tasks.map((task) => [
    task.id, task.user_id, stripImportantPrefix(task.task_text), task.task_text,
    isTaskImportant(task.task_text), task.completed ? "completed" : "pending",
    task.completed, task.section,
    task.completed ? effectiveGroup(task) : task.group_title?.trim() || task.analytics_group?.trim() || "Uncategorized",
    task.group_title, task.analytics_group, task.task_date, task.created_at,
    task.completed ? completionDays(task) : null,
  ].map(csvCell).join(","));
  return "\uFEFF" + [TASK_EXPORT_COLUMNS.join(","), ...rows].join("\r\n") + "\r\n";
}

export async function collectAllTasks(
  fetchPage: (from: number, to: number) => Promise<ExportTask[]>,
): Promise<ExportTask[]> {
  const tasks: ExportTask[] = [];
  for (let from = 0; ; from += TASK_EXPORT_PAGE_SIZE) {
    const page = await fetchPage(from, from + TASK_EXPORT_PAGE_SIZE - 1);
    tasks.push(...page);
    if (page.length < TASK_EXPORT_PAGE_SIZE) return tasks;
  }
}

export function fetchAllTasks(userId: string): Promise<ExportTask[]> {
  return collectAllTasks(async (from, to) => {
    const { data, error } = await supabase.from("daily_tasks")
      .select("*").eq("user_id", userId)
      .order("created_at", { ascending: true }).order("id", { ascending: true })
      .range(from, to);
    if (error) throw error;
    return data ?? [];
  });
}

export async function downloadTaskCsv(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}