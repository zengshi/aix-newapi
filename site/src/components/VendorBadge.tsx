import { Building2 } from 'lucide-react'

const vendorLogos: Record<string, string> = {
  Alibaba: 'qwen',
  DeepSeek: 'deepseek',
  MiniMax: 'minimax',
  Moonshot: 'kimi',
  'Moonshot AI': 'kimi',
  Tencent: 'tencent-hunyuan',
  Xiaomi: 'xiaomi-mimo',
  'Z.AI': 'zai',
}

export function VendorBadge(props: { name: string }) {
  const logo = vendorLogos[props.name]
  return (
    <span className='inline-flex items-center gap-2 whitespace-nowrap'>
      <span className='inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border)] bg-white'>
        {logo ? (
          <img
            src={`/stc/model-logos/${logo}.svg`}
            alt=''
            width={22}
            height={22}
            loading='lazy'
            className='size-[22px] object-contain'
          />
        ) : (
          <Building2 aria-hidden='true' className='size-5 text-neutral-500' />
        )}
      </span>
      <span>{props.name}</span>
    </span>
  )
}
