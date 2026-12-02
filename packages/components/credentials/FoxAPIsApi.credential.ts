import { INodeParams, INodeCredential } from '../src/Interface'

class FoxAPIsApi implements INodeCredential {
    label: string
    name: string
    version: number
    description: string
    inputs: INodeParams[]

    constructor() {
        this.label = 'FoxAPIs API'
        this.name = 'foxapisApi'
        this.version = 1.0
        this.description =
            'Get a key with free starting credits at <a target="_blank" href="https://foxapis.com/trial">foxapis.com/trial</a>'
        this.inputs = [
            {
                label: 'FoxAPIs API Key',
                name: 'foxapisApiKey',
                type: 'password'
            }
        ]
    }
}

module.exports = { credClass: FoxAPIsApi }
