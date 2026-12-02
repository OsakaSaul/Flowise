import { convertMultiOptionsToStringArray, getCredentialData, getCredentialParam } from '../../../src/utils'
import { createFoxAPIsTools } from './core'
import type { ICommonObject, INode, INodeData, INodeParams } from '../../../src/Interface'

class FoxAPIs_Tools implements INode {
    label: string
    name: string
    version: number
    type: string
    icon: string
    category: string
    description: string
    baseClasses: string[]
    credential: INodeParams
    inputs: INodeParams[]

    constructor() {
        this.label = 'FoxAPIs'
        this.name = 'foxapisTool'
        this.version = 1.0
        this.type = 'FoxAPIs'
        this.icon = 'foxapis.svg'
        this.category = 'Tools'
        this.description = 'Sourced records on people, companies, funding, layoffs and executive changes'
        this.baseClasses = [this.type, 'Tool']
        this.credential = {
            label: 'Connect Credential',
            name: 'credential',
            type: 'credential',
            credentialNames: ['foxapisApi']
        }
        this.inputs = [
            {
                label: 'Actions',
                name: 'actions',
                type: 'multiOptions',
                options: [
                    {
                        label: 'Enrich Person',
                        name: 'enrichPerson'
                    },
                    {
                        label: 'Find Work Email',
                        name: 'findEmail'
                    },
                    {
                        label: 'Form D Raises',
                        name: 'formDRaises'
                    },
                    {
                        label: 'Layoff Notices',
                        name: 'layoffs'
                    },
                    {
                        label: 'Executive Changes',
                        name: 'executiveChanges'
                    }
                ]
            }
        ]
    }

    async init(nodeData: INodeData, _: string, options: ICommonObject): Promise<any> {
        const credentialData = await getCredentialData(nodeData.credential ?? '', options)
        const apiKey = getCredentialParam('foxapisApiKey', credentialData, nodeData)

        if (!apiKey) {
            throw new Error('No FoxAPIs API key provided')
        }

        const actions = convertMultiOptionsToStringArray(nodeData.inputs?.actions)
        if (!actions.length) {
            throw new Error('Select at least one FoxAPIs action')
        }

        return createFoxAPIsTools({ actions, apiKey })
    }
}

module.exports = { nodeClass: FoxAPIs_Tools }
