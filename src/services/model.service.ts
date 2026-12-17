import catalog from "../data/models.json";
import type { LLMModel } from "../types";
export const models = catalog.models as unknown as LLMModel[];
export const catalogVersion = catalog.version;
export const verifiedAt = catalog.verifiedAt;
export const getModel = (id: string) => models.find((m) => m.id === id);
