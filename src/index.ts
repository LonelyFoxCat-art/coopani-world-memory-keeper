import { DEFAULT_ROOT, MemoryWorld } from './world.ts';

export const MEMORY_KEEPER = {
  id: 'memory-keeper',
  label: '记忆整理',
  defaults: () => ({ enabled: false, root: DEFAULT_ROOT, depth: 3, logMonths: 2 }),
  create: (ctx) => new MemoryWorld({ ctx }),
  describe: {
    tools: [],
    events: [],
  },
};

export default MEMORY_KEEPER;
