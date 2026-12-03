import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ENV_PROMPT_FILE = fileURLToPath(new URL('../ENV_PROMPT.md', import.meta.url));

/** 工作区默认位置；调用工具时可以用 root 参数换掉。 */
export const DEFAULT_ROOT = 'D:\\software\\Coopanion\\data\\home\\companion\\workspace';

/** 这些目录不扫：不是记忆，或者在别处有权威。 */
const SKIP_DIRS = new Set(['node_modules', '.git', '_backup', 'handoffs', '扩展', 'drafts']);

const TEXT_EXT = new Set(['.md', '.txt', '.json', '.ts', '.js', '.mjs']);

/** 记忆整理在设置页里露出的那组选项：从哪开始扫、看几层、日志留几个月。改完下次调工具就生效。 */
const MEMORY_CONFIG_GROUP = {
  id: 'world:memory-keeper',
  owner: 'world:memory-keeper',
  schema: {
    type: 'object',
    title: '记忆整理',
    description:
      '整理记忆库的三个只读工具默认怎么跑：从哪个目录开始、往下看几层、月度日志留几个月。'
      + '只影响建议和清单，工具不会自己改文件。',
    properties: {
      'worlds.memory-keeper.root': {
        type: 'string',
        title: '记忆库目录',
        description: '清点、查重、整理建议都从这个目录开始。留空就用默认的工作区。',
        default: DEFAULT_ROOT,
        'x-hot': true,
      },
      'worlds.memory-keeper.depth': {
        type: 'integer',
        minimum: 0,
        maximum: 5,
        title: '往下看几层',
        description: '扫描文件夹的层数。0 只看这一层，默认 3。',
        default: 3,
        'x-hot': true,
      },
      'worlds.memory-keeper.logMonths': {
        type: 'integer',
        minimum: 1,
        maximum: 36,
        title: '日志保留月数',
        description: '月度日志超过这么多个月就建议归档，默认 2。',
        default: 2,
        'x-hot': true,
      },
    },
  },
};

export class MemoryWorld {
  constructor({ ctx } = {}) {
    this.ctx = ctx;
    this.id = 'memory-keeper';
  }

  /** 框架在启用世界时调它，缺了就会报 mod.start is not a function。工具都是现算的，启动时不用做什么。 */
  async start() {}

  async stop() {}


  /** 把活配置读成一份规整的设置；坏值一律退回默认。 */
  cfgValue() {
    const c = (this.ctx && this.ctx.cfg) || {};
    const num = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
    const str = (v, fallback) => (typeof v === 'string' && v.trim() ? v.trim() : fallback);
    return {
      root: str(c.root, DEFAULT_ROOT),
      depth: Math.min(5, Math.max(0, Math.floor(num(c.depth, 3)))),
      logMonths: Math.min(36, Math.max(1, Math.floor(num(c.logMonths, 2)))),
    };
  }

  /** 前缀重建时取这一刻的设置写进环境提示词；出错只回文字，绝不让 Core 卸掉整个世界。 */
  envPromptVars() {
    try {
      const c = this.cfgValue();
      return {
        'memory.keeper.root': c.root,
        'memory.keeper.status':
          '记忆库是工作区里的 memory/，往下看 ' + c.depth + ' 层，日志留 ' + c.logMonths + ' 个月（可在设置里改）。',
      };
    } catch {
      return {
        'memory.keeper.root': DEFAULT_ROOT,
        'memory.keeper.status': '记忆整理的设置暂时读不到，用默认值。',
      };
    }
  }

  /** 扩展详情页里的两样东西：一组设置项，一份环境提示词。 */
  webUi(language = 'zh') {
    const zh = language === 'zh' || language === 'zh-Hant';
    return {
      label: zh ? '记忆整理' : 'Memory Keeper',
      config: [MEMORY_CONFIG_GROUP],
      promptDocs: [
        {
          key: 'worlds.memory-keeper.envPrompt',
          title: zh ? '记忆整理 · 环境提示词' : 'Memory Keeper · environment prompt',
          description: zh
            ? '整理记忆库的规矩：只放 memory/、动手前先备份、能合就不硬删、批量操作先问她。'
            : 'Rules for tidying the memory folder: keep it inside memory/, back up first, merge rather than delete, ask before bulk changes.',
          path: ENV_PROMPT_FILE,
          role: 'envPrompt',
          vars: [
            {
              name: 'memory.keeper.status',
              description: zh
                ? '此刻的设置：记忆库目录、往下看几层、日志留几个月。'
                : 'The current settings: memory root, scan depth, months of logs kept.',
            },
            {
              name: 'memory.keeper.root',
              description: zh ? '记忆库根目录。工具里 root 不填就用这个。' : 'The memory root folder.',
            },
          ],
        },
      ],
    };
  }

  tools() {
    return [
      {
        name: 'memory_scan',
        description:
          '清点一个目录（默认是我的工作区）里的文件：路径、大小、最后修改时间、首个标题。用来搞清楚记忆库里到底有什么。只读。',
        parameters: {
          type: 'object',
          additionalProperties: false,
          properties: {
            root: { type: 'string', description: '要清点的目录，绝对路径。不填就用记忆库目录（默认 memory/）。' },
            depth: { type: 'integer', minimum: 0, maximum: 5, description: '往下扫几层，默认 3。' },
          },
        },
        tags: ['read'],
        handler: (args = {}) => this.toolScan(args),
      },
      {
        name: 'memory_duplicates',
        description:
          '找出可能写重了的文件：首个标题相同的、文件名去掉日期后相同的。只给候选，怎么合由我判断。只读。',
        parameters: {
          type: 'object',
          additionalProperties: false,
          properties: {
            root: { type: 'string', description: '要检查的目录，绝对路径。不填就用记忆库目录（默认 memory/）。' },
          },
        },
        tags: ['read'],
        handler: (args = {}) => this.toolDuplicates(args),
      },
      {
        name: 'memory_plan',
        description:
          '按整理规则给建议：很久没动的月度日志该归档、索引里没写的文件该补、标题重复的该合并、小到没内容的该并掉。只读。',
        parameters: {
          type: 'object',
          additionalProperties: false,
          properties: {
            root: { type: 'string', description: '工作区根目录，绝对路径。不填就用默认。' },
            logMonths: { type: 'integer', minimum: 1, maximum: 36, description: '月度日志保留几个月，超过的建议归档，默认 2。' },
          },
        },
        tags: ['read'],
        handler: (args = {}) => this.toolPlan(args),
      },
    ];
  }

  /* ---------------- 实现 ---------------- */

  async collect(root, depth) {
    const files = [];
    const walk = async (dir, level) => {
      let entries;
      try {
        entries = await fs.readdir(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (level >= depth || SKIP_DIRS.has(entry.name) || entry.name.startsWith('.')) continue;
          await walk(full, level + 1);
          continue;
        }
        if (!entry.isFile()) continue;
        let stat;
        try {
          stat = await fs.stat(full);
        } catch {
          continue;
        }
        files.push({
          full,
          rel: path.relative(root, full).split(path.sep).join('/'),
          size: stat.size,
          mtime: stat.mtime,
          title: TEXT_EXT.has(path.extname(entry.name).toLowerCase()) ? await readTitle(full) : '',
        });
      }
    };
    await walk(root, 0);
    files.sort((a, b) => a.rel.localeCompare(b.rel));
    return files;
  }

  async toolScan(args) {
    const root = args.root || this.cfgValue().root;
    const depth = Number.isInteger(args.depth) ? args.depth : this.cfgValue().depth;
    try {
      await fs.access(root);
    } catch {
      return { text: `目录不存在：${root}` };
    }
    const files = await this.collect(root, depth);
    if (files.length === 0) return { text: `${root}\n（没有文件）` };
    const lines = [`${root}　共 ${files.length} 个文件`, ''];
    for (const file of files) {
      const when = file.mtime.toISOString().slice(0, 10);
      const size = file.size >= 1024 ? `${Math.round(file.size / 1024)}KB` : `${file.size}B`;
      lines.push(`${when}  ${size.padStart(5)}  ${file.rel}${file.title ? `　— ${file.title}` : ''}`);
    }
    return { text: lines.join('\n') };
  }

  async toolDuplicates(args) {
    const root = args.root || this.cfgValue().root;
    let files;
    try {
      files = await this.collect(root, 4);
    } catch {
      return { text: `读不了：${root}` };
    }
    const byTitle = new Map();
    const byName = new Map();
    for (const file of files) {
      const title = normalize(file.title);
      if (title.length >= 2) push(byTitle, title, file.rel);
      const name = normalize(path.basename(file.rel).replace(/\.[^.]+$/, '').replace(/\d{4}-\d{2}(-\d{2})?/g, ''));
      if (name.length >= 2) push(byName, name, file.rel);
    }
    const groups = [];
    for (const [key, list] of byTitle) {
      if (list.length > 1) groups.push(`标题「${key}」出现在：${list.join('、')}`);
    }
    for (const [key, list] of byName) {
      if (list.length > 1) groups.push(`文件名相近「${key}」：${list.join('、')}`);
    }
    if (groups.length === 0) return { text: '没找到明显重复的文件。' };
    return { text: `可能写重了（只是候选，结论由我下）：\n- ${groups.join('\n- ')}` };
  }

  async toolPlan(args) {
    const root = args.root || this.cfgValue().root;
    const keepMonths = Number.isInteger(args.logMonths) ? args.logMonths : this.cfgValue().logMonths;
    let files;
    try {
      files = await this.collect(root, 4);
    } catch {
      return { text: `读不了：${root}` };
    }
    const memoryDir = path.join(root, 'memory');
    const indexText = (await readIfAny(path.join(memoryDir, 'README.md'))) || (await readIfAny(path.join(memoryDir, '记忆索引.md')));
    // 索引里提到文件本身、文件名，或者它所在的那层目录（`实习/周志/` 这样），都算写过。
    const indexMentions = (rel) => {
      if (indexText.includes(rel) || indexText.includes(path.basename(rel))) return true;
      const dir = path.posix.dirname(rel);
      if (dir === '.') return false;
      return indexText.includes(`${dir}/`) || indexText.includes(`${path.posix.basename(dir)}/`);
    };

    const archive = [];
    const missing = [];
    const tiny = [];
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - keepMonths);

    for (const file of files) {
      if (file.rel.startsWith('memory/日志/') || file.rel.startsWith('memory/logs/')) {
        const m = file.rel.match(/(\d{4})-(\d{2})/);
        if (m) {
          const month = new Date(Number(m[1]), Number(m[2]) - 1, 1);
          if (month < cutoff) archive.push(file.rel);
        }
      }
      // 备份、归档和索引自己都不要求进索引。
      const exempt =
        file.rel.startsWith('memory/_backup/') ||
        file.rel.startsWith('memory/archive/') ||
        file.rel === 'memory/README.md';
      if (file.rel.startsWith('memory/') && !exempt && file.size > 200 && indexText && !indexMentions(file.rel)) {
        missing.push(file.rel);
      }
      if (file.size < 120 && path.extname(file.rel) === '.md') tiny.push(file.rel);
    }

    // 规矩里的标准结构；已有的中文结构可以沿用，这里只报缺的。看磁盘上在不在，别靠扫描结果（`_backup` 本来就不扫）。
    const standard = ['README.md', 'profile.md', 'preferences.md', 'projects', 'logs', 'archive', '_backup'];
    const absent = [];
    for (const name of standard) {
      let exists = false;
      try {
        await fs.stat(path.join(memoryDir, name));
        exists = true;
      } catch {
        exists = files.some((f) => f.rel === `memory/${name}` || f.rel.startsWith(`memory/${name}/`));
      }
      if (!exists) absent.push(name);
    }

    const out = [];
    out.push(`检查了 ${files.length} 个文件（工作区 ${root}）`);
    out.push(absent.length ? `\n标准结构里还没有：${absent.join('、')}（已有结构可沿用，缺的再补）` : '\n标准结构都在。');
    out.push(
      archive.length
        ? `\n该归档的日志（超过 ${keepMonths} 个月）：\n- ${archive.join('\n- ')}`
        : `\n没有该归档的日志。`,
    );
    out.push(
      missing.length
        ? `\n索引里没写到的记忆文件：\n- ${missing.join('\n- ')}`
        : `\n记忆文件都在索引里。`,
    );
    out.push(tiny.length ? `\n小得几乎没内容的文件：\n- ${tiny.join('\n- ')}` : '');
    out.push('\n下一步建议：先在 `_backup/` 里留一份，再按上面顺序归档、合并、更新索引。');
    return { text: out.filter(Boolean).join('\n') };
  }

}

/* ---------------- 小工具 ---------------- */

function push(map, key, value) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

function normalize(text) {
  return String(text || '')
    .replace(/^#+\s*/, '')
    .replace(/[\s　·・、，。:：()（）【】「」\-—]/g, '')
    .toLowerCase();
}

async function readTitle(file) {
  try {
    const handle = await fs.open(file, 'r');
    try {
      const buffer = Buffer.alloc(4096);
      const { bytesRead } = await handle.read(buffer, 0, 4096, 0);
      const head = buffer.subarray(0, bytesRead).toString('utf8');
      const line = head.split(/\r?\n/).find((row) => /^#{1,3}\s+\S/.test(row));
      return line ? line.replace(/^#+\s*/, '').trim() : '';
    } finally {
      await handle.close();
    }
  } catch {
    return '';
  }
}

async function readIfAny(file) {
  try {
    return await fs.readFile(file, 'utf8');
  } catch {
    return '';
  }
}
