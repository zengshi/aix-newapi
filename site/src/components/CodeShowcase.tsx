import { Check, Copy, Terminal } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

import { siteConfig } from '@/config/site.config'
import { getRuntimeApiBaseUrl } from '@/lib/api'
import { pickText, useSiteLang } from '@/lib/i18n'

type TabId = 'openai' | 'claude' | 'gemini' | 'curl'

export function CodeShowcase() {
  const [lang] = useSiteLang()
  const [tab, setTab] = useState<TabId>('openai')
  const [copied, setCopied] = useState(false)
  const [baseUrl, setBaseUrl] = useState<string>(siteConfig.brand.apiBaseUrl)

  useEffect(() => {
    setBaseUrl(getRuntimeApiBaseUrl())
  }, [])

  const origin = baseUrl.replace(/\/v1$/, '')

  const snippets = useMemo<Record<TabId, { label: string; code: string }>>(
    () => ({
      openai: {
        label: 'OpenAI SDK',
        code: `import OpenAI from "openai";

const client = new OpenAI({
  baseURL: "${baseUrl}",
  apiKey: process.env.AIX_API_KEY,
});

const response = await client.responses.create({
  model: "gpt-5.4",
  input: "Explain zero-downtime model failover in 2 sentences.",
});

console.log(response.output_text);`,
      },
      claude: {
        label: 'Anthropic SDK',
        code: `import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({
  baseURL: "${origin}",
  apiKey: process.env.AIX_API_KEY,
});

const msg = await client.messages.create({
  model: "claude-sonnet-4-6",
  max_tokens: 1024,
  messages: [{ role: "user", content: "Write a clean Go rate limiter." }],
});`,
      },
      gemini: {
        label: 'Gemini Native',
        code: `curl "${origin}/v1beta/models/gemini-2.5-pro:generateContent" \\
  -H "x-goog-api-key: $AIX_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "contents": [{ "parts": [{ "text": "Hello Gemini via unified gateway!" }] }]
  }'`,
      },
      curl: {
        label: 'cURL',
        code: `curl "${baseUrl}/chat/completions" \\
  -H "Authorization: Bearer $AIX_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "claude-opus-4-6",
    "stream": true,
    "messages": [
      { "role": "user", "content": "Summarize our quarterly metrics." }
    ]
  }'`,
      },
    }),
    [baseUrl, origin]
  )

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippets[tab].code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore clipboard errors
    }
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[#0b0d12] text-zinc-100 shadow-2xl">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/90 bg-zinc-950/90 px-4 py-2.5">
        <div className="flex items-center gap-1.5">
          <Terminal className="mr-1.5 size-4 text-sky-400" />
          {(Object.keys(snippets) as TabId[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                tab === key
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-zinc-400 hover:bg-zinc-800/80 hover:text-zinc-200'
              }`}
            >
              {snippets[key].label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300 transition-colors hover:border-zinc-700 hover:text-white"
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
      <pre className="code-block overflow-x-auto p-5 text-[13px] leading-relaxed text-zinc-200">
        <code>{snippets[tab].code}</code>
      </pre>
    </div>
  )
}
