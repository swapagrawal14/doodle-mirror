export const START: string;
export const END: string;
export function specTitle(dir: string, md: string): string;
export function specSummary(md: string): string;
export function buildFeatureList(specs: { dir: string; requirements: string }[]): string;
export function replaceFeatures(readme: string, list: string): string;
