import { BookOpen, Check, Copy, KeyRound, Layers, Terminal, Wrench } from 'lucide-react'
import { useEffect, useState } from 'react'

import { siteConfig } from '@/config/site.config'
import { getRuntimeApiBaseUrl } from '@/lib/api'
import { pickText, useSiteLang } from '@/lib/i18n'

function CopyCodeBlock({ code, title }: { code: string; title: string }) {
  const [lang] = useSiteLang()
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      // ignore
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-[var(--border)] bg-[#0b0d12] text-zinc-100">
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2 text-xs text-zinc-400">
        <span>{title}</span>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex items-center gap-1 rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-zinc-300 hover:text-white"
        >
          {copied ? (
            <>
              <Check className="size-3.5 text-emerald-400" />
              {pickText(lang, '已复制', 'Copied')}
            </>
          ) : (
            <>
              <Copy className="size-3.5" />
              {pickText(lang, '复制', 'Copy')}
            </>
          )}
        </button>
      </div>
      <pre className="code-block overflow-x-auto p-4 text-xs leading-relaxed text-zinc-200">
        <code>{code}</code>
      </pre>
    </div>
  )
}

export function DocsWorkbench() {
  const [lang] = useSiteLang()
  const [baseUrl, setBaseUrl] = useState<string>(siteConfig.brand.apiBaseUrl)

  useEffect(() => {
    setBaseUrl(getRuntimeApiBaseUrl())
  }, [])

  const origin = baseUrl.replace(/\/v1$/, '')

  const sections = [
    { id: 'quickstart', icon: KeyRound, label: pickText(lang, '1. 快速开始', '1. Quickstart') },
    { id: 'protocols', icon: Layers, label: pickText(lang, '2. 多协议接入', '2. Protocols') },
    { id: 'clients', icon: Wrench, label: pickText(lang, '3. 常用客户端配置', '3. Popular Clients') },
    { id: 'errors', icon: BookOpen, label: pickText(lang, '4. 状态码与最佳实践', '4. Errors & Best Practices') },
  ]

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      <aside className="lg:col-span-3">
        <div className="sticky top-24 space-y-1.5">
          <p className="px-3 text-xs font-semibold uppercase tracking-wider text-[var(--fg-subtle)]">
            {pickText(lang, '文档目录', 'On this page')}
          </p>
          {sections.map((sec) => {
            const Icon = sec.icon
            return (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-[var(--fg-muted)] transition-colors hover:bg-[var(--bg-subtle)] hover:text-[var(--fg)]"
              >
                <Icon className="size-4 text-[var(--accent)]" />
                {sec.label}
              </a>
            )
          })}
          <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--bg-subtle)] p-3.5 text-xs">
            <p className="font-medium text-[var(--fg)]">
              {pickText(lang, '当前网关地址', 'Active Base URL')}
            </p>
            <p className="code-block mt-1 break-all text-[var(--accent)]">{baseUrl}</p>
            <a
              href={siteConfig.consoleRoutes.keys}
              className="mt-3 inline-flex items-center gap-1 font-medium text-[var(--fg)] hover:underline"
            >
              <Terminal className="size-3.5" />
              {pickText(lang, '前往控制台创建 API Key →', 'Create API Key in Console →')}
            </a>
          </div>
        </div>
      </aside>

      <div className="space-y-12 lg:col-span-9">
        <section id="quickstart" className="scroll-mt-24 space-y-4">
          <h2 className="text-2xl font-bold tracking-tight">
            {pickText(lang, '1. 快速开始（30 秒接入）', '1. Quickstart (30 seconds)')}
          </h2>
          <p className="text-sm leading-relaxed text-[var(--fg-muted)]">
            {pickText(
              lang,
              '无需更换现有 SDK，只需在控制台生成令牌（sk-...），并将原有 Base URL 替换为当前网关地址即可调用所有已授权模型。',
              'Keep your existing SDKs. Generate an API key (sk-...) in the console and point your SDK Base URL to this gateway.'
            )}
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            {[
              {
                step: '01',
                zh: '登录控制台并在「令牌管理」新建 API Key',
                en: 'Sign in and generate an API Key under Keys',
              },
              {
                step: '02',
                zh: '将 Base URL 指向当前网关地址',
                en: 'Point your SDK or client Base URL to this gateway',
              },
              {
                step: '03',
                zh: '发起请求，实时查看用量与延迟日志',
                en: 'Send requests and inspect live logs in Console',
              },
            ].map((item) => (
              <div key={item.step} className="card-surface p-4">
                <span className="code-block text-xs font-bold text-[var(--accent)]">
                  STEP {item.step}
                </span>
                <p className="mt-2 text-xs leading-relaxed text-[var(--fg-muted)]">
                  {pickText(lang, item.zh, item.en)}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section id="protocols" className="scroll-mt-24 space-y-5">
          <h2 className="text-2xl font-bold tracking-tight">
            {pickText(lang, '2. 原生多协议代码示例', '2. Native Multi-Protocol Examples')}
          </h2>

          <CopyCodeBlock
            title="Python · OpenAI Chat Completions / Responses"
            code={`from openai import OpenAI

client = OpenAI(
    base_url="${baseUrl}",
    api_key="sk-your-api-key",
)

resp = client.chat.completions.create(
    model="gpt-5.4",
    messages=[{"role": "user", "content": "Hello!"}],
)
print(resp.choices[0].message.content)`}
          />

          <CopyCodeBlock
            title="TypeScript · Anthropic Claude Messages (/v1/messages)"
            code={`import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({
  baseURL: "${origin}",
  apiKey: "sk-your-api-key",
});

const message = await client.messages.create({
  model: "claude-sonnet-4-6",
  max_tokens: 1024,
  messages: [{ role: "user", content: "Review this architecture." }],
});
console.log(message.content);`}
          />

          <CopyCodeBlock
            title="cURL · Google Gemini Native (/v1beta/models)"
            code={`curl "${origin}/v1beta/models/gemini-2.5-pro:generateContent" \\
  -H "x-goog-api-key: sk-your-api-key" \\
  -H "Content-Type: application/json" \\
  -d '{"contents":[{"parts":[{"text":"Explain attention mechanisms"}]}]}'`}
          />
        </section>

        <section id="clients" className="scroll-mt-24 space-y-5">
          <h2 className="text-2xl font-bold tracking-tight">
            {pickText(lang, '3. 主流 AI 编程与对话客户端配置', '3. IDE & CLI Client Setup')}
          </h2>

          <CopyCodeBlock
            title="Claude Code (Terminal Environment Variables)"
            code={`export ANTHROPIC_BASE_URL="${origin}"
export ANTHROPIC_AUTH_TOKEN="sk-your-api-key"
claude`}
          />

          <CopyCodeBlock
            title="Codex CLI (~/.codex/config.toml)"
            code={`model_provider = "aix"

[model_providers.aix]
name = "AIX Gateway"
base_url = "${baseUrl}"
env_key = "AIX_API_KEY"
wire_api = "responses"`}
          />

          <div className="card-surface p-5 text-sm">
            <h3 className="font-semibold">Cursor / Cherry Studio / OpenWebUI</h3>
            <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-[var(--fg-muted)]">
              <li>
                <strong>OpenAI Base URL：</strong>
                <code className="code-block text-[var(--accent)]">{baseUrl}</code>
              </li>
              <li>
                <strong>Anthropic Base URL：</strong>
                <code className="code-block text-[var(--accent)]">{origin}</code>
              </li>
              <li>
                {pickText(
                  lang,
                  'API Key 填入控制台生成的 sk-... 令牌，勾选自定义模型名即可拉取模型列表。',
                  'Use your sk-... key from Console and fetch models directly via /v1/models.'
                )}
              </li>
            </ul>
          </div>
        </section>

        <section id="errors" className="scroll-mt-24 space-y-4">
          <h2 className="text-2xl font-bold tracking-tight">
            {pickText(lang, '4. 常见状态码与生产建议', '4. Status Codes & Production Tips')}
          </h2>
          <div className="overflow-hidden rounded-xl border border-[var(--border)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border)] bg-[var(--bg-subtle)] text-[var(--fg-muted)]">
                <tr>
                  <th className="px-4 py-2.5 font-medium">HTTP</th>
                  <th className="px-4 py-2.5 font-medium">
                    {pickText(lang, '含义与处理建议', 'Meaning & Action')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                <tr>
                  <td className="code-block px-4 py-2.5 font-semibold">401</td>
                  <td className="px-4 py-2.5 text-[var(--fg-muted)]">
                    {pickText(
                      lang,
                      'API Key 无效、已禁用或额度不足，请前往控制台检查令牌状态。',
                      'Invalid, disabled, or depleted API key. Check your key status in Console.'
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="code-block px-4 py-2.5 font-semibold">403</td>
                  <td className="px-4 py-2.5 text-[var(--fg-muted)]">
                    {pickText(
                      lang,
                      '当前令牌或分组无权访问所请求的模型，请在控制台确认模型白名单。',
                      'Token or group does not permit this model. Review model limits in Console.'
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="code-block px-4 py-2.5 font-semibold">429</td>
                  <td className="px-4 py-2.5 text-[var(--fg-muted)]">
                    {pickText(
                      lang,
                      '触发速率限制或上游繁忙，建议客户端开启指数退避重试。',
                      'Rate limited or upstream congested. Use exponential backoff retry on client side.'
                    )}
                  </td>
                </tr>
                <tr>
                  <td className="code-block px-4 py-2.5 font-semibold">500 / 503</td>
                  <td className="px-4 py-2.5 text-[var(--fg-muted)]">
                    {pickText(
                      lang,
                      '上游瞬时异常，网关会自动执行多路容灾；持续异常可查看服务状态页。',
                      'Transient upstream failure; gateway automatically fails over. Check /model-status if persistent.'
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  )
}
