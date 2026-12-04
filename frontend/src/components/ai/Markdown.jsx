import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { cn, copyText } from '../../lib/utils'

/**
 * A deliberately small Markdown renderer.
 *
 * It supports headings, paragraphs, bold/italic text, inline code, fenced code
 * blocks, lists, blockquotes, tables, safe links and simple $math$ spans. It
 * does not use dangerouslySetInnerHTML and it does not fetch remote content.
 * LaTeX is shown as styled monospace rather than typeset; that limitation is
 * stated in the assistant disclosure instead of being hidden.
 */

const SAFE_HREF = /^(https?:\/\/|mailto:|tel:|\/|#)/i

function Inline({ text }) {
  const nodes = []
  const pattern = /(`[^`]+`|\*\*[\s\S]+?\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\)|\$[^$\n]+\$)/g
  let last = 0
  let match
  let key = 0
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) nodes.push(text.slice(last, match.index))
    const token = match[0]
    if (token.startsWith('`')) {
      nodes.push(
        <code key={key++} className="rounded bg-white/[0.07] px-1 py-0.5 font-mono text-[0.92em] text-atlas-cyan">
          {token.slice(1, -1)}
        </code>,
      )
    } else if (token.startsWith('**')) {
      nodes.push(
        <strong key={key++} className="font-semibold text-slate-100">
          {token.slice(2, -2)}
        </strong>,
      )
    } else if (token.startsWith('*')) {
      nodes.push(
        <em key={key++} className="italic text-slate-200">
          {token.slice(1, -1)}
        </em>,
      )
    } else if (token.startsWith('[')) {
      const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token)
      if (link && SAFE_HREF.test(link[2])) {
        nodes.push(
          <a
            key={key++}
            href={link[2]}
            target="_blank"
            rel="noreferrer noopener"
            className="text-atlas-cyan underline decoration-atlas-cyan/30 underline-offset-2 hover:decoration-atlas-cyan"
          >
            {link[1]}
          </a>,
        )
      } else {
        nodes.push(token)
      }
    } else if (token.startsWith('$')) {
      nodes.push(
        <code key={key++} className="rounded bg-atlas-violet/10 px-1 py-0.5 font-mono text-[0.92em] text-atlas-violet">
          {token.slice(1, -1)}
        </code>,
      )
    }
    last = match.index + token.length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}

function CodeBlock({ code, language, compact }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    const ok = await copyText(code)
    if (ok) {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    }
  }
  return (
    <div className="my-2 overflow-hidden rounded-lg border border-white/[0.09] bg-[#030a13]">
      <div className="flex items-center justify-between border-b border-white/[0.06] px-2.5 py-1">
        <span className="font-mono text-[8.5px] uppercase tracking-[0.12em] text-atlas-faint">{language || 'code'}</span>
        <button onClick={copy} className="flex items-center gap-1 text-[8.5px] text-atlas-faint hover:text-atlas-cyan">
          {copied ? <Check size={9} /> : <Copy size={9} />} {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className={cn('overflow-x-auto px-2.5 py-2 text-slate-200', compact ? 'text-[10px]' : 'text-[11px]')}>
        <code className="font-mono leading-relaxed">{code}</code>
      </pre>
    </div>
  )
}

function Table({ rows, compact }) {
  const [head, ...body] = rows
  return (
    <div className="my-2 overflow-x-auto rounded-lg border border-white/[0.08]">
      <table className={cn('w-full border-collapse text-left', compact ? 'text-[9.5px]' : 'text-[10.5px]')}>
        <thead className="bg-white/[0.04]">
          <tr>
            {head.map((cell, index) => (
              <th key={index} className="border-b border-white/[0.08] px-2 py-1.5 font-semibold text-slate-200">
                <Inline text={cell} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, rowIndex) => (
            <tr key={rowIndex} className="odd:bg-white/[0.015]">
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} className="border-b border-white/[0.04] px-2 py-1.5 align-top text-slate-300">
                  <Inline text={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function splitRow(line) {
  let value = line.trim()
  if (value.startsWith('|')) value = value.slice(1)
  if (value.endsWith('|')) value = value.slice(0, -1)
  return value.split('|').map((cell) => cell.trim())
}

const isTableSeparator = (line) => /^\s*\|?[\s:|-]*-[\s:|-]*\|?\s*$/.test(line) && line.includes('-')

export function Markdown({ text = '', compact = false, streaming = false }) {
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n')
  const blocks = []
  let i = 0
  let key = 0

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      i += 1
      continue
    }

    // Fenced code
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim()
      const body = []
      i += 1
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        body.push(lines[i])
        i += 1
      }
      i += 1
      blocks.push(<CodeBlock key={key++} code={body.join('\n')} language={language} compact={compact} />)
      continue
    }

    // Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const rows = [splitRow(line)]
      i += 2
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
        rows.push(splitRow(lines[i]))
        i += 1
      }
      blocks.push(<Table key={key++} rows={rows} compact={compact} />)
      continue
    }

    // Headings
    const heading = /^(#{1,4})\s+(.*)$/.exec(trimmed)
    if (heading) {
      const level = heading[1].length
      const sizes = compact
        ? ['text-[12px]', 'text-[11.5px]', 'text-[11px]', 'text-[10.5px]']
        : ['text-[15px]', 'text-[13.5px]', 'text-[12.5px]', 'text-[11.5px]']
      blocks.push(
        <p key={key++} className={cn('mt-2 mb-1 font-semibold text-slate-100 first:mt-0', sizes[level - 1])}>
          <Inline text={heading[2]} />
        </p>,
      )
      i += 1
      continue
    }

    // Horizontal rule
    if (/^([-*_])\1{2,}$/.test(trimmed)) {
      blocks.push(<hr key={key++} className="my-2 border-white/[0.08]" />)
      i += 1
      continue
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const body = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        body.push(lines[i].trim().replace(/^>\s?/, ''))
        i += 1
      }
      blocks.push(
        <blockquote key={key++} className="my-1.5 border-l-2 border-atlas-cyan/40 pl-2.5 text-atlas-muted">
          <Inline text={body.join(' ')} />
        </blockquote>,
      )
      continue
    }

    // Lists
    if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line)
      const items = []
      while (i < lines.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-*+]|\d+[.)])\s+/, ''))
        i += 1
      }
      const ListTag = ordered ? 'ol' : 'ul'
      blocks.push(
        <ListTag
          key={key++}
          className={cn('my-1 space-y-1 pl-4', ordered ? 'list-decimal' : 'list-disc', compact ? 'text-[10.5px]' : 'text-[11.5px]')}
        >
          {items.map((item, index) => (
            <li key={index} className="leading-relaxed text-slate-300 marker:text-atlas-cyan/70">
              <Inline text={item} />
            </li>
          ))}
        </ListTag>,
      )
      continue
    }

    // Paragraph: collect until a blank line or the start of another block.
    const paragraph = []
    while (i < lines.length) {
      const current = lines[i]
      const currentTrimmed = current.trim()
      if (!currentTrimmed) break
      if (
        currentTrimmed.startsWith('```') ||
        /^(#{1,4})\s+/.test(currentTrimmed) ||
        currentTrimmed.startsWith('>') ||
        /^\s*([-*+]|\d+[.)])\s+/.test(current) ||
        /^([-*_])\1{2,}$/.test(currentTrimmed) ||
        (currentTrimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break
      }
      paragraph.push(currentTrimmed)
      i += 1
    }
    if (paragraph.length) {
      blocks.push(
        <p key={key++} className={cn('leading-relaxed text-slate-300', compact ? 'text-[10.5px]' : 'text-[11.5px]')}>
          <Inline text={paragraph.join(' ')} />
        </p>,
      )
    } else {
      i += 1
    }
  }

  if (!blocks.length && !streaming) {
    return <p className="text-[10.5px] text-atlas-faint">No response text.</p>
  }

  return (
    <div className={cn('space-y-1.5', compact && 'space-y-1')}>
      {blocks}
      {streaming && <span className="inline-block h-3 w-1.5 animate-pulse rounded-sm bg-atlas-cyan align-middle" />}
    </div>
  )
}
