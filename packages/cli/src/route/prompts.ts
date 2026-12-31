import { input, select } from '@inquirer/prompts';

/** The questions the generator can ask. Tests pass their own. */
export interface Prompts {
  input(question: {
    message: string;
    default?: string;
    /** True, or what is wrong with the answer. */
    validate: (answer: string) => true | string;
  }): Promise<string>;
  select(question: {
    message: string;
    choices: { value: string; name: string }[];
  }): Promise<string>;
}

export const prompts: Prompts = {
  input: (question) => input(question),
  select: (question) => select(question),
};
