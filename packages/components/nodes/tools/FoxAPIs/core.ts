import { z } from 'zod/v3'
import { DynamicStructuredTool } from '../OpenAPIToolkit/core'
import { TOOL_ARGS_PREFIX, formatToolError } from '../../../src/agents'
import { secureFetch } from '../../../src/httpSecurity'

export const desc = `Use this when you need sourced records on people, companies, funding, layoffs or executive changes from FoxAPIs`

export const FOXAPIS_BASE_URL = 'https://api.foxapis.com'

export const FOXAPIS_ACTIONS = ['enrichPerson', 'findEmail', 'formDRaises', 'layoffs', 'executiveChanges'] as const
export type FoxAPIsAction = (typeof FOXAPIS_ACTIONS)[number]

export interface FoxAPIsToolsArgs {
    actions: string[]
    apiKey: string
    baseUrl?: string
}

const EnrichPersonSchema = z.object({
    name: z.string().describe('Full name of the person'),
    company: z.string().optional().describe('Their company, if known'),
    title: z.string().optional().describe('Their job title, if known'),
    linkedin_url: z.string().optional().describe('LinkedIn profile address, if known'),
    domain: z.string().optional().describe('Company web domain, if known')
})

const FindEmailSchema = z.object({
    website: z.string().describe('Company website or domain, for example example.com'),
    name: z.string().optional().describe('Full name of the person, when known')
})

const FormDRaisesSchema = z.object({
    state: z.string().optional().describe('Two-letter US state code'),
    industry: z.string().optional().describe('Industry group text'),
    amount_min: z.number().optional().describe('Smallest offering amount in US dollars'),
    date_from: z.string().optional().describe('Filed on or after this date (YYYY-MM-DD)'),
    date_to: z.string().optional().describe('Filed on or before this date (YYYY-MM-DD)'),
    limit: z.number().optional().default(10).describe('Most records to return; each returned record is charged')
})

const LayoffsSchema = z.object({
    company: z.string().optional().describe('Company name words'),
    state: z.string().optional().describe('Two-letter US state code'),
    date_from: z.string().optional().describe('Notices on or after this date (YYYY-MM-DD)'),
    date_to: z.string().optional().describe('Notices on or before this date (YYYY-MM-DD)'),
    min_employees: z.number().optional().describe('Smallest number of affected employees'),
    limit: z.number().optional().default(10).describe('Most records to return; each returned record is charged')
})

const ExecutiveChangesSchema = z.object({
    company: z.string().optional().describe('Words from the company name'),
    person: z.string().optional().describe('First and last name of the person'),
    cik: z.number().optional().describe('SEC CIK number'),
    filed_from: z.string().optional().describe('Filed on or after this date (YYYY-MM-DD)'),
    filed_to: z.string().optional().describe('Filed on or before this date (YYYY-MM-DD)'),
    page_size: z.number().optional().default(10).describe('Most filings to return; each returned filing is charged')
})

class BaseFoxAPIsTool extends DynamicStructuredTool {
    protected apiKey: string = ''
    protected apiBase: string = FOXAPIS_BASE_URL

    constructor(args: any) {
        super(args)
        this.apiKey = args.apiKey ?? ''
        this.apiBase = (args.apiBase ?? FOXAPIS_BASE_URL).replace(/\/+$/, '')
    }

    async makeRequest({
        method,
        path,
        body,
        query,
        params
    }: {
        method: 'GET' | 'POST'
        path: string
        body?: Record<string, any>
        query?: Record<string, any>
        params?: any
    }): Promise<string> {
        const search = new URLSearchParams()
        for (const [key, value] of Object.entries(query ?? {})) {
            if (value !== undefined && value !== null && value !== '') search.append(key, String(value))
        }
        const qs = search.toString()
        const url = `${this.apiBase}${path}${qs ? `?${qs}` : ''}`

        const cleanBody = body
            ? Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined && value !== null && value !== ''))
            : undefined

        const response = await secureFetch(url, {
            method,
            headers: {
                Authorization: `Bearer ${this.apiKey}`,
                'Content-Type': 'application/json',
                Accept: 'application/json'
            },
            body: cleanBody ? JSON.stringify(cleanBody) : undefined
        })

        if (!response.ok) {
            const errorText = await response.text()
            throw new Error(`FoxAPIs API Error ${response.status}: ${errorText.slice(0, 300)}`)
        }

        const data = await response.text()
        return data + TOOL_ARGS_PREFIX + JSON.stringify(params)
    }
}

class EnrichPersonTool extends BaseFoxAPIsTool {
    constructor(args: any) {
        super({
            name: 'foxapis_enrich_person',
            description: 'Resolve a named person to sourced identity and contact fields',
            schema: EnrichPersonSchema,
            baseUrl: '',
            method: 'POST',
            headers: {},
            apiKey: args.apiKey,
            apiBase: args.baseUrl
        })
    }

    async _call(arg: any): Promise<string> {
        try {
            return await this.makeRequest({ method: 'POST', path: '/v1/enrich_person', body: { ...arg, mode: 'light' }, params: arg })
        } catch (error) {
            return formatToolError(`Error enriching person: ${error}`, arg)
        }
    }
}

class FindEmailTool extends BaseFoxAPIsTool {
    constructor(args: any) {
        super({
            name: 'foxapis_find_work_email',
            description:
                'Find the best work email for a person at a company website, with its verification status. Charged only when found',
            schema: FindEmailSchema,
            baseUrl: '',
            method: 'POST',
            headers: {},
            apiKey: args.apiKey,
            apiBase: args.baseUrl
        })
    }

    async _call(arg: any): Promise<string> {
        try {
            return await this.makeRequest({ method: 'POST', path: '/v1/find_email', body: arg, params: arg })
        } catch (error) {
            return formatToolError(`Error finding email: ${error}`, arg)
        }
    }
}

class FormDRaisesTool extends BaseFoxAPIsTool {
    constructor(args: any) {
        super({
            name: 'foxapis_form_d_raises',
            description: 'List SEC Form D private-placement raises, filtered by state, industry, amount and filing date',
            schema: FormDRaisesSchema,
            baseUrl: '',
            method: 'GET',
            headers: {},
            apiKey: args.apiKey,
            apiBase: args.baseUrl
        })
    }

    async _call(arg: any): Promise<string> {
        try {
            return await this.makeRequest({ method: 'GET', path: '/v1/raises/form-d/list', query: arg, params: arg })
        } catch (error) {
            return formatToolError(`Error listing Form D raises: ${error}`, arg)
        }
    }
}

class LayoffsTool extends BaseFoxAPIsTool {
    constructor(args: any) {
        super({
            name: 'foxapis_layoffs',
            description: 'List US WARN-notice layoff records, filtered by company, state, date and number of affected employees',
            schema: LayoffsSchema,
            baseUrl: '',
            method: 'GET',
            headers: {},
            apiKey: args.apiKey,
            apiBase: args.baseUrl
        })
    }

    async _call(arg: any): Promise<string> {
        try {
            return await this.makeRequest({ method: 'GET', path: '/v1/layoffs/list', query: arg, params: arg })
        } catch (error) {
            return formatToolError(`Error listing layoffs: ${error}`, arg)
        }
    }
}

class ExecutiveChangesTool extends BaseFoxAPIsTool {
    constructor(args: any) {
        super({
            name: 'foxapis_executive_changes',
            description: 'Executive appointments and departures reported on SEC Form 8-K Item 5.02, newest first',
            schema: ExecutiveChangesSchema,
            baseUrl: '',
            method: 'POST',
            headers: {},
            apiKey: args.apiKey,
            apiBase: args.baseUrl
        })
    }

    async _call(arg: any): Promise<string> {
        try {
            return await this.makeRequest({ method: 'POST', path: '/v1/executive_changes', body: arg, params: arg })
        } catch (error) {
            return formatToolError(`Error listing executive changes: ${error}`, arg)
        }
    }
}

export const createFoxAPIsTools = (args: FoxAPIsToolsArgs): DynamicStructuredTool[] => {
    const { actions = [], apiKey, baseUrl } = args
    const toolArgs = { apiKey, baseUrl }
    const tools: DynamicStructuredTool[] = []

    if (actions.includes('enrichPerson')) tools.push(new EnrichPersonTool(toolArgs))
    if (actions.includes('findEmail')) tools.push(new FindEmailTool(toolArgs))
    if (actions.includes('formDRaises')) tools.push(new FormDRaisesTool(toolArgs))
    if (actions.includes('layoffs')) tools.push(new LayoffsTool(toolArgs))
    if (actions.includes('executiveChanges')) tools.push(new ExecutiveChangesTool(toolArgs))

    return tools
}
