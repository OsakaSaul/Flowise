const { nodeClass: FoxAPIs_Tools } = require('./FoxAPIs')
import { createFoxAPIsTools } from './core'
import { secureFetch } from '../../../src/httpSecurity'

jest.mock('../../../src/utils', () => ({
    getCredentialData: jest.fn(async () => ({ foxapisApiKey: 'demo-key' })),
    getCredentialParam: jest.fn((name: string, data: any) => data[name]),
    convertMultiOptionsToStringArray: jest.fn((value: any) => (Array.isArray(value) ? value : JSON.parse(value || '[]')))
}))

jest.mock('../../../src/agents', () => ({
    TOOL_ARGS_PREFIX: '\n\n----FLOWISE_TOOL_ARGS----\n\n',
    formatToolError: (message: string, params: any) => message + '\n\n----FLOWISE_TOOL_ARGS----\n\n' + JSON.stringify(params)
}))

jest.mock('../../../src/httpSecurity', () => ({
    secureFetch: jest.fn()
}))

jest.mock('../OpenAPIToolkit/core', () => ({
    DynamicStructuredTool: class {
        name: string
        description: string
        schema: any
        headers: any
        constructor(fields: any) {
            this.name = fields.name
            this.description = fields.description
            this.schema = fields.schema
            this.headers = fields.headers
        }
    }
}))

const mockFetch = secureFetch as unknown as jest.Mock

function reply(body: unknown, status = 200) {
    return {
        ok: status < 400,
        status,
        text: async () => JSON.stringify(body)
    }
}

function find(tools: any[], name: string): any {
    const tool = tools.find((t) => t.name === name)
    if (!tool) throw new Error(`No tool ${name}`)
    return tool
}

describe('FoxAPIs node', () => {
    beforeEach(() => {
        mockFetch.mockReset()
    })

    it('exposes a credential and the five actions', () => {
        const node = new FoxAPIs_Tools()
        expect(node.credential.credentialNames).toEqual(['foxapisApi'])
        const actions = node.inputs[0].options.map((o: any) => o.name)
        expect(actions).toEqual(['enrichPerson', 'findEmail', 'formDRaises', 'layoffs', 'executiveChanges'])
    })

    it('returns only the selected tools', async () => {
        const node = new FoxAPIs_Tools()
        const tools = await node.init({ inputs: { actions: ['findEmail', 'layoffs'] }, credential: 'cred' }, '', {})
        expect(tools.map((t: any) => t.name)).toEqual(['foxapis_find_work_email', 'foxapis_layoffs'])
    })

    it('requires an action', async () => {
        const node = new FoxAPIs_Tools()
        await expect(node.init({ inputs: { actions: [] }, credential: 'cred' }, '', {})).rejects.toThrow('Select at least one')
    })

    it('posts the email lookup with the bearer key', async () => {
        mockFetch.mockResolvedValue(reply({ email: 'a@example.com' }))
        const tools = createFoxAPIsTools({ actions: ['findEmail'], apiKey: 'demo-key' })
        const out = await find(tools, 'foxapis_find_work_email')._call({ website: 'example.com' })
        expect(out).toContain('a@example.com')
        const [url, init] = mockFetch.mock.calls[0]
        expect(url).toBe('https://api.foxapis.com/v1/find_email')
        expect(init.method).toBe('POST')
        expect(init.headers.Authorization).toBe('Bearer demo-key')
        expect(JSON.parse(init.body)).toEqual({ website: 'example.com' })
    })

    it('sends light mode for person enrichment', async () => {
        mockFetch.mockResolvedValue(reply({ ok: true }))
        const tools = createFoxAPIsTools({ actions: ['enrichPerson'], apiKey: 'k' })
        await find(tools, 'foxapis_enrich_person')._call({ name: 'Ada Lovelace', company: 'Analytical' })
        expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toEqual({ name: 'Ada Lovelace', company: 'Analytical', mode: 'light' })
    })

    it('puts list filters in the query string and skips empty ones', async () => {
        mockFetch.mockResolvedValue(reply({ records: [] }))
        const tools = createFoxAPIsTools({ actions: ['formDRaises', 'layoffs'], apiKey: 'k' })
        await find(tools, 'foxapis_form_d_raises')._call({ state: 'CA', industry: '', amount_min: 1000000, limit: 10 })
        expect(mockFetch.mock.calls[0][0]).toBe('https://api.foxapis.com/v1/raises/form-d/list?state=CA&amount_min=1000000&limit=10')
        await find(tools, 'foxapis_layoffs')._call({ company: 'Acme' })
        expect(mockFetch.mock.calls[1][0]).toBe('https://api.foxapis.com/v1/layoffs/list?company=Acme')
    })

    it('posts executive changes', async () => {
        mockFetch.mockResolvedValue(reply({ filings: [] }))
        const tools = createFoxAPIsTools({ actions: ['executiveChanges'], apiKey: 'k' })
        await find(tools, 'foxapis_executive_changes')._call({ company: 'Acme' })
        expect(mockFetch.mock.calls[0][0]).toBe('https://api.foxapis.com/v1/executive_changes')
        expect(JSON.parse(mockFetch.mock.calls[0][1].body)).toEqual({ company: 'Acme' })
    })

    it('returns API errors to the agent instead of throwing', async () => {
        mockFetch.mockResolvedValue(reply({ detail: 'no credits' }, 402))
        const tools = createFoxAPIsTools({ actions: ['layoffs'], apiKey: 'k' })
        const out = await find(tools, 'foxapis_layoffs')._call({})
        expect(out).toContain('FoxAPIs API Error 402')
    })
})
