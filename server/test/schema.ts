import { execFileSync } from 'child_process';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  interface ProvidedContext {
    schema: string;
  }
}

/** Makes the SQL of the database once, instead of for every app. */
export default (project: TestProject) => {
  const args = ['prisma', 'migrate', 'diff', '--from-empty', '--to-schema', 'prisma/schema.prisma'];
  project.provide('schema', execFileSync('npx', [...args, '--script'], { encoding: 'utf8' }));
};
