import { useEffect, useState } from 'react'

import { siteConfig } from '@/config/site.config'
import { fetchLegalDocument } from '@/lib/api'
import { pickText, useSiteLang } from '@/lib/i18n'

interface LegalDocProps {
  endpoint: '/api/privacy-policy' | '/api/user-agreement'
  kind: 'privacy' | 'terms'
}

export function LegalDoc({ endpoint, kind }: LegalDocProps) {
  const [lang] = useSiteLang()
  const [remoteContent, setRemoteContent] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    void fetchLegalDocument(endpoint, controller.signal).then((doc) => {
      setRemoteContent(doc)
      setLoaded(true)
    })
    return () => controller.abort()
  }, [endpoint])

  if (!loaded) {
    return <div className="card-surface h-64 animate-pulse bg-[var(--bg-subtle)]" />
  }

  if (remoteContent) {
    return (
      <article className="card-surface whitespace-pre-wrap p-6 text-sm leading-relaxed text-[var(--fg-muted)] sm:p-8">
        {remoteContent}
      </article>
    )
  }

  const company = siteConfig.legal.companyName

  if (kind === 'privacy') {
    return (
      <article className="card-surface space-y-5 p-6 text-sm leading-relaxed text-[var(--fg-muted)] sm:p-8">
        <p>
          {pickText(
            lang,
            `${company} 高度重视用户数据与 API 调用隐私。本政策说明我们在提供统一模型 API 网关服务期间如何收集、使用和保护相关信息。`,
            `${company} respects your privacy and API workload confidentiality. This policy describes how we handle account and telemetry information.`
          )}
        </p>
        <h3 className="text-base font-semibold text-[var(--fg)]">
          {pickText(lang, '1. 我们收集的信息', '1. Information We Collect')}
        </h3>
        <p>
          {pickText(
            lang,
            '我们仅收集维持账号认证、配额结算与安全风控所需的最少信息（如注册邮箱、令牌标识、请求时间、消耗 Token 数量及状态码），默认不将用户业务 Prompt 用于模型训练。',
            'We collect only the minimum data needed for authentication, quota billing, and abuse prevention (account email, key metadata, request timestamps, token counts, and HTTP status codes).'
          )}
        </p>
        <h3 className="text-base font-semibold text-[var(--fg)]">
          {pickText(lang, '2. 数据安全与存储', '2. Security & Retention')}
        </h3>
        <p>
          {pickText(
            lang,
            '全链路采用 HTTPS/TLS 加密传输，API 密钥与密码使用高强度摘要/加密保护。你可随时在控制台吊销或轮换 API 密钥。',
            'All traffic is encrypted in transit via TLS. Credentials are securely hashed and you can rotate or revoke API keys anytime from Console.'
          )}
        </p>
      </article>
    )
  }

  return (
    <article className="card-surface space-y-5 p-6 text-sm leading-relaxed text-[var(--fg-muted)] sm:p-8">
      <p>
        {pickText(
          lang,
          `欢迎使用 ${company} 提供的统一大模型 API 网关服务。注册账号或调用接口即表示你同意遵守以下条款。`,
          `Welcome to ${company}. By creating an account or calling our APIs, you agree to the terms below.`
        )}
      </p>
      <h3 className="text-base font-semibold text-[var(--fg)]">
        {pickText(lang, '1. 合规使用规范', '1. Acceptable Use')}
      </h3>
      <p>
        {pickText(
          lang,
          '请妥善保管你的 API Key，不得用于违法违规、恶意攻击、绕过速率限制或侵犯第三方知识产权的用途。',
          'Keep your API keys confidential and do not use the service for unlawful activities, abuse, rate-limit evasion, or intellectual property infringement.'
        )}
      </p>
      <h3 className="text-base font-semibold text-[var(--fg)]">
        {pickText(lang, '2. 计费与服务可用性', '2. Billing & Availability')}
      </h3>
      <p>
        {pickText(
          lang,
          '平台按照公开定价页展示的倍率与实际 Token 消耗实时结算。我们持续通过多线路路由与监控探针保障服务高可用。',
          'Usage is billed transparently based on published model pricing and actual token consumption. We maintain high availability through multi-route routing and continuous health probing.'
        )}
      </p>
    </article>
  )
}
