/**
 * コードのシンタックスハイライト (highlight.js のコアとよく使う言語だけ)。
 * 本文に ``` があるときだけ動的 import で読み込む。
 *
 * highlight.js の出力 (HTML 文字列) は v-html では表示しない。
 * DOMParser で読んで、span のクラス名と文字列だけを取り出した木にしてから描画する。
 */
import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import c from 'highlight.js/lib/languages/c'
import cpp from 'highlight.js/lib/languages/cpp'
import css from 'highlight.js/lib/languages/css'
import go from 'highlight.js/lib/languages/go'
import java from 'highlight.js/lib/languages/java'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import python from 'highlight.js/lib/languages/python'
import rust from 'highlight.js/lib/languages/rust'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'
import { MAX_HIGHLIGHT_LENGTH } from './codeBlocks'

const LANGUAGES = { bash, c, cpp, css, go, java, javascript, json, python, rust, sql, typescript, xml, yaml }
for (const [name, lang] of Object.entries(LANGUAGES)) hljs.registerLanguage(name, lang)

/** ハイライト結果の木。文字列か、クラス名付きの span */
export type HlNode = string | { cls: string; children: HlNode[] }

/** 言語名を自動判定するときに、これより低い確からしさなら色を付けない */
const MIN_RELEVANCE = 5
const CLASS = /^[a-z][\w-]*$/i

/** 対応している言語か (別名を含む。例: js, ts, sh, html) */
export function isKnownLanguage(lang: string): boolean {
  return Boolean(lang && hljs.getLanguage(lang))
}

/** highlight.js の HTML 出力を、文字列と span だけの木にする (それ以外の要素・属性は捨てる) */
export function htmlToNodes(html: string): HlNode[] {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  const walk = (node: Node): HlNode[] => {
    const out: HlNode[] = []
    node.childNodes.forEach((child) => {
      if (child.nodeType === 3) {
        out.push(child.textContent ?? '')
      } else if (child.nodeType === 1) {
        const el = child as Element
        const children = walk(el)
        if (el.tagName.toLowerCase() === 'span') {
          const cls = (el.getAttribute('class') ?? '')
            .split(/\s+/)
            .filter((c) => CLASS.test(c))
            .join(' ')
          out.push({ cls, children })
        } else {
          out.push(...children)
        }
      }
    })
    return out
  }
  return walk(doc.body)
}

/** コードに色を付ける。色を付けないときは null */
export function highlightCode(code: string, lang: string): HlNode[] | null {
  if (!code || code.length > MAX_HIGHLIGHT_LENGTH) return null
  try {
    if (isKnownLanguage(lang)) return htmlToNodes(hljs.highlight(code, { language: lang, ignoreIllegals: true }).value)
    const auto = hljs.highlightAuto(code)
    if (!auto.language || auto.relevance < MIN_RELEVANCE) return null
    return htmlToNodes(auto.value)
  } catch {
    return null
  }
}

/** 木から元の文字列を取り出す (テスト・確認用) */
export function nodesToText(nodes: HlNode[]): string {
  return nodes.map((n) => (typeof n === 'string' ? n : nodesToText(n.children))).join('')
}
