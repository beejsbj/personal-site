import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const hook = fileURLToPath(new URL('../../.githooks/pre-push', import.meta.url))
const scanner = 'scripts/privacy/privacy-scan.mjs'
const canary = 'zq-synthetic-private'
const mail = name => [name, 'fixture-mail.local'].join('@')
const zero = '0'.repeat(40)

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'privacy-history-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))

  // Even inside a Git hook, inherit no repository pointers, identity, config, secrets or summary file.
  // CI suppresses host-derived names. Both "remotes" are local tracking refs with transports disabled.
  const env = {
    PATH: process.env.PATH, HOME: cwd, GIT_CONFIG_NOSYSTEM: '1', GIT_ALLOW_PROTOCOL: '',
    CI: 'true', PRIVACY_PATTERNS: canary,
  }
  function run(command, args, input, extra = {}) {
    const result = spawnSync(command, args, { cwd, env: { ...env, ...extra }, input, encoding: 'utf8' })
    if (result.error) throw result.error
    return result
  }
  function git(...args) {
    const result = run('git', args)
    assert.equal(result.status, 0, `git ${args[0]} failed in fixture`)
    return result.stdout.trim()
  }
  function write(file, line) {
    mkdirSync(dirname(join(cwd, file)), { recursive: true })
    writeFileSync(join(cwd, file), `${line}\n`)
    git('add', '--', file)
  }
  function commit(message, ...args) {
    git('commit', '-qm', message, ...args)
    return git('rev-parse', 'HEAD')
  }

  git('init', '--template=', '-q', '-b', 'main')
  git('config', 'user.name', 'Practice')
  git('config', 'user.email', 'practice@example.com')
  git('remote', 'add', 'origin', './destination')
  git('remote', 'add', 'other', './unrelated')
  mkdirSync(join(cwd, 'scripts/privacy'), { recursive: true })
  copyFileSync(new URL('./privacy-scan.mjs', import.meta.url), join(cwd, scanner))
  write('LICENSE', 'Synthetic licence for the test repository')
  write('shared.md', 'common')
  const root = commit('common ancestor')
  git('update-ref', 'refs/remotes/origin/main', root)
  git('checkout', '-qb', 'topic')
  write('shared.md', 'topic')
  const base = commit('published topic')
  git('update-ref', 'refs/remotes/origin/topic', base)

  function mergeMain(resolution, ...args) {
    git('checkout', '-q', 'main')
    write('shared.md', 'main')
    const inherited = commit('published main', ...args)
    git('update-ref', 'refs/remotes/origin/main', inherited)
    git('checkout', '-q', 'topic')
    assert.equal(run('git', ['merge', '--no-commit', 'main']).status, 1)
    assert.equal(git('diff', '--name-only', '--diff-filter=U'), 'shared.md')
    write('shared.md', resolution)
    const head = commit('resolve conflict')
    assert.equal(git('rev-parse', 'HEAD^2'), inherited)
    return { inherited, head }
  }

  function prePush(remoteSha = base) {
    const ref = remoteSha === zero ? 'refs/heads/new' : 'refs/heads/topic'
    const input = `refs/heads/topic ${git('rev-parse', 'HEAD')} ${ref} ${remoteSha}\n`
    return run('sh', [hook, 'origin', './destination'], input)
  }

  // Mirror the three PR inputs in privacy.yml independently, so one failure cannot hide another.
  function ci(mode, input) {
    return run(process.execPath, [scanner, mode], input, {
      GITHUB_ACTIONS: 'true', BASE_SHA: base, HEAD_SHA: git('rev-parse', 'HEAD'),
    })
  }
  const ciCommits = () => ci('text', git('log', '--format=%an%n%ae%n%cn%n%ce%n%B', `${base}..HEAD`))
  return { git, write, commit, mergeMain, base, prePush, ci, ciCommits }
}

function check(result, status, ...expected) {
  assert.equal(result.status, status)
  const output = result.stdout + result.stderr
  assert.ok(!output.includes(canary) && !output.includes('fixture-mail'), 'scanner must mask fixture values')
  for (const finding of expected) assert.ok(output.includes(finding), `missing: ${finding}`)
}

test('existing push and PR both flag an author inherited from destination main, even with a clean merge', t => {
  const r = fixture(t)
  const { inherited, head } = r.mergeMain('clean resolution', `--author=Practice <${mail('inherited')}>`)
  assert.equal(r.git('merge-base', r.base, head), r.base)
  assert.equal(r.git('rev-list', `${r.base}..${head}`), `${head}\n${inherited}`)
  assert.equal(r.git('rev-list', head, '--not', '--remotes=origin'), head)

  check(r.prePush(), 1, 'No personal paths, emails or identities in the added lines', 'i***@***.local')
  check(r.ci('diff'), 0, 'Licence present')
  check(r.ciCommits(), 1, 'i***@***.local')
  check(r.prePush(zero), 0, 'No personal paths, emails or identities in the text')
})

test('an unrelated remote can hide new commit metadata from --remotes, but not from the existing push or PR', t => {
  const r = fixture(t)
  const { head } = r.mergeMain('clean resolution', `--author=Practice <${mail('inherited')}>`)
  r.git('config', 'user.email', mail('committer'))
  const unpublished = r.commit(`new message ${mail('message')}`, '--allow-empty', `--author=Practice <${mail('author')}>`)
  const expected = ['a***@***.local', 'c***@***.local', 'm***@***.local']
  check(r.prePush(zero), 1, ...expected)
  r.git('update-ref', 'refs/remotes/other/topic', unpublished)
  assert.equal(r.git('rev-list', unpublished, '--not', '--remotes'), '')
  assert.equal(r.git('rev-list', unpublished, '--not', '--remotes=origin'), `${unpublished}\n${head}`)
  check(r.prePush(), 1, ...expected)
  check(r.ciCommits(), 1, ...expected)
})

test('push and PR diff scan a merge resolution, a transient line and a private filename', t => {
  const r = fixture(t)
  r.mergeMain(canary)
  r.write('temporary.md', canary)
  r.commit('add line')
  r.write('temporary.md', 'clean')
  r.write(`${canary}.md`, 'clean')
  const head = r.commit('replace line and add file')
  r.git('update-ref', 'refs/remotes/other/topic', head)

  const expected = ['shared.md:1  private-list', 'temporary.md:1  private-list', '[a file name]:0  private-list']
  check(r.prePush(), 1, ...expected)
  check(r.ci('diff'), 1, ...expected)
  check(r.ciCommits(), 0, 'No personal paths, emails or identities in the text')
})

test('a PR description is scanned separately from clean commits and files', t => {
  const r = fixture(t)
  r.mergeMain('clean resolution')
  check(r.prePush(), 0, 'Licence present')
  check(r.ci('diff'), 0, 'Licence present')
  check(r.ciCommits(), 0, 'No personal paths, emails or identities in the text')
  check(r.ci('text', `description\n${canary}\n`), 1, '(text):2  private-list')
})

test('push and PR reject a private value even in a comment in the fixture allowlist', t => {
  const r = fixture(t)
  r.write('.github/privacy-allow.txt', `# ${canary}`)
  r.commit('comment')
  const expected = 'privacy-allow.txt contains a private value'
  check(r.prePush(), 1, expected)
  check(r.ci('diff'), 2, expected)
})
