#!/usr/bin/env node

import { Duct } from '@docfide/duct'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'

const persistPath = process.env['DUCT_PERSIST_PATH'] || process.argv[2]
const duct = new Duct({ persistPath })

const server = new McpServer({
  name: 'duct-mcp',
  version: '0.1.0',
  description: 'Search and query documents indexed by Duct',
})

server.tool(
  'search',
  'Search indexed documents by relevance',
  { query: z.string().describe('Search query string'), topK: z.number().min(1).max(50).optional().default(10) },
  async ({ query, topK }) => {
    try {
      const results = await duct.search(query, topK)
      return {
        content: [{
          type: 'text',
          text: results.length === 0
            ? 'No results found.'
            : results.map((r, i) =>
                `[${i + 1}] Score: ${r.score.toFixed(3)} | ${r.chunk.documentPath}${r.chunk.heading ? ' > ' + r.chunk.heading : ''}\n${r.chunk.content.slice(0, 1000)}`
              ).join('\n\n---\n\n'),
        }],
      }
    } catch (err) {
      return { content: [{ type: 'text', text: `Error: ${(err as Error).message}` }], isError: true }
    }
  },
)

server.tool(
  'ask',
  'Ask a question and get an AI-generated answer with citations',
  { question: z.string().describe('Your question'), topK: z.number().min(1).max(20).optional().default(5) },
  async ({ question, topK }) => {
    try {
      const result = await duct.ask(question, topK)
      const sources = result.sources.map(s =>
        `  [${s.score.toFixed(2)}] ${s.documentPath}${s.heading ? ' > ' + s.heading : ''}`
      ).join('\n')
      return {
        content: [{
          type: 'text',
          text: `Answer:\n${result.answer}\n\nSources:\n${sources}\n\n(${result.time}ms)`,
        }],
      }
    } catch (err) {
      return { content: [{ type: 'text', text: `Error: ${(err as Error).message}` }], isError: true }
    }
  },
)

server.tool(
  'index',
  'Index files, directories, or URLs for search',
  { path: z.string().describe('File path, directory path, or URL to index') },
  async ({ path }) => {
    try {
      const result = await duct.index(path)
      return {
        content: [{
          type: 'text',
          text: `Indexed ${result.documents} document(s) → ${result.chunks} chunk(s) in ${result.time}ms`,
        }],
      }
    } catch (err) {
      return { content: [{ type: 'text', text: `Error: ${(err as Error).message}` }], isError: true }
    }
  },
)

server.tool(
  'list_documents',
  'List all indexed documents',
  {},
  async () => {
    try {
      const docs = duct.getDocuments()
      if (docs.length === 0) {
        return { content: [{ type: 'text', text: 'No documents indexed.' }] }
      }
      return {
        content: [{
          type: 'text',
          text: docs.map(d =>
            `${d.path} (${d.format}, ${d.chunkCount} chunks, ${new Date(d.indexedAt).toISOString()})`
          ).join('\n'),
        }],
      }
    } catch (err) {
      return { content: [{ type: 'text', text: `Error: ${(err as Error).message}` }], isError: true }
    }
  },
)

server.tool(
  'stats',
  'Get index statistics',
  {},
  async () => {
    const s = duct.stats()
    return {
      content: [{ type: 'text', text: `Documents: ${s.documents}\nChunks: ${s.chunks}` }],
    }
  },
)

const transport = new StdioServerTransport()
await server.connect(transport)
