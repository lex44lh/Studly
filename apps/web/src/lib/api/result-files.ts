import { ApiError, apiMutation, apiRequest } from "./client";

export type ResultFile = { id: string; filename: string; size: number; created_at: string };
export type ResultFiles = { files: ResultFile[]; can_upload: boolean; max_file_size: number; max_total_size: number; max_files: number };
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const positive = (n: unknown) => typeof n === "number" && Number.isSafeInteger(n) && n > 0;
const bad = () => { throw new ApiError(502, null); };
function path(id: number, fileId?: string) {
  if (!positive(id) || (fileId !== undefined && !uuid.test(fileId))) throw new ApiError(404, null);
  return `orders/${id}/result-files/${fileId ? fileId + "/" : ""}`;
}
function readFile(data: ResultFile) {
  if (!data || !uuid.test(data.id) || typeof data.filename !== "string" || !data.filename ||
    !positive(data.size) || typeof data.created_at !== "string" || !Number.isFinite(Date.parse(data.created_at))) bad();
  return data;
}
export const resultDownloadPath = (orderId: number, id: string) => "/api/v2/" + path(orderId, id);
export const resultFilesClient = {
  async list(id: number, signal?: AbortSignal) {
    const data = await apiRequest<ResultFiles>(path(id), { version: 2, signal });
    if (!data || !Array.isArray(data.files) || typeof data.can_upload !== "boolean" ||
      !positive(data.max_files) || !positive(data.max_file_size) || !positive(data.max_total_size)) bad();
    return { ...data, files: data.files.map(readFile) };
  },
  async upload(id: number, file: File, key: string, signal?: AbortSignal) {
    const body = new FormData();
    body.append("file", file);
    body.append("request_key", key);
    return readFile(await apiMutation<ResultFile>(path(id), "POST", body, signal, 2));
  },
  remove(id: number, fileId: string, signal?: AbortSignal) {
    return apiMutation<void>(path(id, fileId), "DELETE", undefined, signal, 2);
  },
};

export function resultSelectionProblem(pending: readonly File[], current: ResultFiles) {
  if (pending.length + current.files.length > current.max_files) return `Можно прикрепить до ${current.max_files} файлов.`;
  if (pending.some(file => !file.size)) return "Пустые файлы загрузить нельзя.";
  if (pending.some(file => file.size > current.max_file_size)) return `Один файл может занимать до ${fileSize(current.max_file_size)}.`;
  if (pending.reduce((sum, file) => sum + file.size, 0) + current.files.reduce((sum, file) => sum + file.size, 0) > current.max_total_size)
    return `Общий размер файлов заказа должен быть не больше ${fileSize(current.max_total_size)}.`;
  return "";
}
const ruSize = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });
export function fileSize(bytes: number) {
  const [divisor, suffix] = bytes >= 1024 ** 3 ? [1024 ** 3, "ГиБ"] : bytes >= 1024 ** 2 ? [1024 ** 2, "МиБ"] : bytes >= 1024 ? [1024, "КиБ"] : [1, "Б"];
  return `${ruSize.format(bytes / divisor)} ${suffix}`;
}
