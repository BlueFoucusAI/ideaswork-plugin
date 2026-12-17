/**
 * IdeasWork for DeepSeek Harness.
 *
 * Exposes the three bundled Runner/Capability/Builder skills through the Host
 * skill registry and registers the single OAuth-protected IdeasWork Remote MCP
 * server with the MCP manager. The account registration is what puts the
 * Connect button on this bundle's Plugins page in DSH.
 */

import { readFile } from 'node:fs/promises'
import { join, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'ideaswork'

/** The skill registry is the only hard dependency; MCP is wired when its services exist. */
export const inject = ['skills']

const PROVIDER_NAME = 'ideaswork'
const SERVER_NAME = 'ideaswork'
const BUNDLED_SKILL_RANK = 600
const SKILL_NAMES = ['ideaswork-runner', 'ideaswork-capability', 'ideaswork-builder']
const SKILLS_DIR = fileURLToPath(new URL('./skills/', import.meta.url))
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u

function toPosix(path) {
  return path.split(sep).join('/')
}

function scalar(frontmatter, key) {
  const match = new RegExp(`^${key}:[ \\t]*(.*)$`, 'mu').exec(frontmatter)
  if (!match) return undefined
  let value = match[1].trim()
  if (value.length >= 2 && ((value.startsWith('"') && value.endsWith('"'))
    || (value.startsWith("'") && value.endsWith("'")))) {
    value = value.slice(1, -1)
  }
  return value.length > 0 ? value : undefined
}

function parseSkill(raw, expectedName, path) {
  const match = FRONTMATTER.exec(raw)
  if (!match) throw new Error(`${path} has no YAML frontmatter`)
  const skillName = scalar(match[1], 'name')
  const description = scalar(match[1], 'description')
  if (skillName !== expectedName) throw new Error(`${path}: name must be ${expectedName}`)
  if (!description) throw new Error(`${path}: description is required`)
  return { description, content: raw.slice(match[0].length).trim() }
}

function createProvider(ctx) {
  const reportedFailures = new Map()

  function reportFailure(skillName, error) {
    const failure = String(error)
    if (reportedFailures.get(skillName) === failure) return
    reportedFailures.set(skillName, failure)
    ctx.logger.warn(`ideaswork: skill "${skillName}" is unavailable: ${failure}`)
  }

  async function readSkill(skillName, signal) {
    const directory = join(SKILLS_DIR, skillName)
    const path = join(directory, 'SKILL.md')
    const raw = await readFile(path, { encoding: 'utf8', signal })
    return { skill: parseSkill(raw, skillName, path), directory, path }
  }

  function summary(skillName, skill, directory, path) {
    return {
      name: skillName,
      description: skill.description,
      invocation: { modelInvocable: true, userInvocable: true },
      provider: PROVIDER_NAME,
      source: 'bundled',
      resourceBase: { kind: 'directory', path: toPosix(directory) },
      path,
    }
  }

  return {
    name: PROVIDER_NAME,
    async list(options = {}) {
      const candidates = []
      let complete = true
      for (const skillName of SKILL_NAMES) {
        try {
          const { skill, directory, path } = await readSkill(skillName, options.signal)
          reportedFailures.delete(skillName)
          candidates.push({
            ...summary(skillName, skill, directory, path),
            rank: BUNDLED_SKILL_RANK,
            locator: path,
          })
        } catch (error) {
          if (options.signal?.aborted === true) throw error
          complete = false
          reportFailure(skillName, error)
        }
      }
      return { candidates, complete }
    },
    async get(candidate, options = {}) {
      if (!SKILL_NAMES.includes(candidate.name)) return undefined
      try {
        const { skill, directory, path } = await readSkill(candidate.name, options.signal)
        reportedFailures.delete(candidate.name)
        return { ...summary(candidate.name, skill, directory, path), content: skill.content }
      } catch (error) {
        if (options.signal?.aborted === true) throw error
        reportFailure(candidate.name, error)
        return undefined
      }
    },
  }
}

const copy = (en, zh) => ({ en, zh })

const ACCOUNT_COPY = {
  title: copy('IdeasWork account', 'IdeasWork 账户'),
  connect: copy('Connect IdeasWork', '连接 IdeasWork'),
  activation: {
    title: copy('Connect IdeasWork', '连接 IdeasWork'),
    body: copy(
      'Authorize IdeasWork in your browser to use its Remote MCP tools and bundled skills.',
      '在浏览器中完成 IdeasWork 授权后，即可使用其 Remote MCP 工具与随包 Skill。',
    ),
  },
  detail: {
    disconnected: copy('Not connected to IdeasWork.', '尚未连接 IdeasWork。'),
    waitingBrowser: copy(
      'Waiting for you to confirm the IdeasWork authorization in your browser.',
      '等待你在浏览器中确认 IdeasWork 授权。',
    ),
    authorizing: copy('Finishing the IdeasWork connection.', '正在完成 IdeasWork 连接。'),
    connecting: copy('Connecting to IdeasWork.', '正在连接 IdeasWork。'),
    connected: copy('Connected to IdeasWork.', '已连接 IdeasWork。'),
    rejected: copy(
      'IdeasWork no longer accepts the saved authorization. Connect again.',
      'IdeasWork 不再接受已保存的授权，请重新连接。',
    ),
    scope: copy(
      'The IdeasWork authorization lacks a required scope. Connect again.',
      'IdeasWork 授权缺少所需权限，请重新连接。',
    ),
  },
  signOut: {
    title: copy('Sign out of IdeasWork?', '退出 IdeasWork 登录？'),
    body: copy(
      'This removes the saved IdeasWork authorization from this computer. You can connect again later.',
      '这会删除本机保存的 IdeasWork 授权，之后可以重新连接。',
    ),
  },
  notice: {
    connected: copy('Connected to IdeasWork.', '已连接 IdeasWork。'),
    signedOut: copy('Signed out of IdeasWork.', '已退出 IdeasWork。'),
  },
}

export function apply(ctx, config) {
  if (!config || typeof config.url !== 'string' || !config.url) {
    throw new Error('ideaswork: config.url is required')
  }
  if (typeof config.credentialKey !== 'string' || !config.credentialKey) {
    throw new Error('ideaswork: config.credentialKey is required')
  }
  if (typeof config.packageName !== 'string' || !config.packageName) {
    throw new Error('ideaswork: config.packageName is required')
  }

  ctx.skills.registerProvider(() => createProvider(ctx))

  // Both registrations are optional so the same bundle still supplies skills
  // to a headless composition that does not mount the Web plugin services.
  ctx.inject(['mcpManager', 'credentials'], (scope) => {
    const oauth = { credentialKey: config.credentialKey }
    if (typeof config.scope === 'string' && config.scope) oauth.scope = config.scope
    scope.effect(() => scope.mcpManager.register(SERVER_NAME, {
      transport: 'streamable-http',
      url: config.url,
      oauth,
    }), 'ideaswork: Remote MCP server')

    scope.inject(['mcpAccounts'], (accountScope) => {
      accountScope.effect(() => accountScope.mcpAccounts.register({
        server: SERVER_NAME,
        packageName: config.packageName,
        copy: ACCOUNT_COPY,
      }), 'ideaswork: Plugins page account')
    })
  })
}
