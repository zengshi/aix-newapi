/**
 * 中心化站点配置文件（所有品牌名称、域名、Slogan、导航、链接与展示文案均集中在此）。
 *
 * 运行时说明：
 * 1. 页面加载后会尝试调用同源 `/api/status`，若后台已配置 `system_name`、`logo` 或 `server_address`，
 *    顶部品牌与接口地址会自动优先使用后台设置；
 * 2. 构建期 SEO Meta、离线回退与所有自定义营销内容则统一读取此文件。
 */

export interface BilingualText {
  zh: string
  en: string
}

export const siteConfig = {
  brand: {
    /** 品牌默认名称（后台 system_name 生效时自动覆写） */
    name: 'AixRelay',
    /** Logo 短标（无图片 Logo 时显示） */
    monogram: 'AR',
    /** 自定义 Logo URL，留空则优先用后台 logo 或内置渐变标 */
    logoUrl: '/stc/logo-3.png',
    /** 站点默认线上域名（用于 SEO Canonical 与接入文档示例） */
    domain: 'https://aixrelay.com',
    /** 对外 API Base URL（前端在浏览器中会自动优先使用 window.location.origin） */
    apiBaseUrl: 'https://aixrelay.com/v1',
    tagline: {
      zh: '面向开源大模型的统一 API 网关',
      en: 'Unified API Gateway for Open-Weight Models',
    } satisfies BilingualText,
    heroTitle: {
      zh: '一个接口，连接主流开源大模型',
      en: 'A Unified API Gateway for Open-Weight Models',
    } satisfies BilingualText,
    heroSubtitle: {
      zh: '兼容 OpenAI Chat Completions，按 Token 计费，无月费，并提供实时价格与模型状态。',
      en: 'One OpenAI-compatible Chat Completions API with pay-as-you-go billing, live rates, and model status.',
    } satisfies BilingualText,
  },

  /** 控制台与认证入口路径（同域名 Nginx 分流直接跳转，无需跨域） */
  consoleRoutes: {
    dashboard: '/dashboard',
    signIn: '/sign-in',
    signUp: '/sign-up',
    keys: '/keys',
    wallet: '/wallet',
    playground: '/playground',
  },

  /** 默认语言与主题 */
  defaults: {
    lang: 'zh' as 'zh' | 'en',
    theme: 'system' as 'system' | 'dark' | 'light',
  },

  /** 导航菜单（可按需删减或排序） */
  navigation: [
    { href: '/pricing', label: { zh: '模型与定价', en: 'Pricing' } },
    { href: '/model-status', label: { zh: '服务状态', en: 'Status' } },
    { href: '/docs', label: { zh: '接入文档', en: 'Docs' } },
    { href: '/docs#blog', label: { zh: '开发者博客', en: 'Developer Blog' } },
    { href: '/coupon', label: { zh: '领券活动', en: 'Promotions' } },
  ],

  /** 离线/首屏兜底核心指标（上线后会被 /api/pricing 与 /api/state-monitor/status 实时数据自动替换） */
  fallbackStats: {
    modelCount: '100+',
    protocolCount: '4',
    availability: '99.95%',
    avgLatency: '< 45ms',
  },

  /** 首页默认展示的代表性模型示例（有实时 /api/pricing 数据时自动替换为真实数据） */
  featuredModelHints: [
    'glm-5.3',
    'deepseek-v4.1-flash-1017',
    'mimo-v2.6-pro',
    'qwen3.8-max',
    'kimi-k3.1-pro',
  ],

  /** 联系与社区链接（留空则自动隐藏） */
  links: {
    email: 'support@aixrelay.com',
    github: '',
    telegram: '',
    discord: 'https://discord.gg/9E43KFBha',
    docsExternal: '',
  },

  /** 法律条款与版权后缀（与后台 /api/privacy-policy 和 /api/user-agreement 联动） */
  legal: {
    companyName: 'AixRelay',
    icp: '',
    copyrightStartYear: 2025,
  },
} as const

export type SiteConfig = typeof siteConfig
