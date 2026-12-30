/** Drops `[key: string]: any`, keeping only the declared fields. */
export type OmitIndexSignature<T> = {
  [K in keyof T as string extends K ? never : K]: T[K];
};
