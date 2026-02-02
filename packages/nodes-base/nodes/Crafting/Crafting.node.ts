import { exec } from 'child_process';
import type {
	IExecuteFunctions,
	IDataObject,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

type ExecResult = {
	exitCode: number;
	stdout: string;
	stderr: string;
};

async function execWithInput(command: string, input?: string): Promise<ExecResult> {
	const result: ExecResult = {
		exitCode: 0,
		stdout: '',
		stderr: '',
	};

	return await new Promise((resolve) => {
		const child = exec(command, { cwd: process.cwd(), maxBuffer: 10 * 1024 * 1024 }, (error, stdout, stderr) => {
			result.stdout = stdout.trim();
			result.stderr = stderr.trim();
			if (error) {
				// exec only gives us error; exit code captured below
				result.stderr = result.stderr || error.message;
			}
			resolve(result);
		});
		if (input) {
			child.stdin?.write(input);
		}
		child.stdin?.end();
		child.on('exit', (code) => {
			result.exitCode = code ?? 0;
		});
	});
}

function repoNameFromUrl(repo: string): string {
	const trimmed = repo.replace(/\/+$/, '');
	const lastSlash = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf(':'));
	const name = lastSlash >= 0 ? trimmed.slice(lastSlash + 1) : trimmed;
	return name.replace(/\.git$/, '') || 'repo';
}

function buildRepoDefinition(repo: string, workspaceName: string): string {
	const repoName = repoNameFromUrl(repo);
	return [
		'workspaces:',
		`  - name: ${workspaceName}`,
		'    checkouts:',
		`      - path: ${repoName}`,
		'        repo:',
		`          git: ${repo}`,
		'',
	].join('\n');
}

export class Crafting implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Crafting',
		name: 'crafting',
		icon: 'fa:cubes',
		iconColor: 'light-blue',
		group: ['output'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Run Crafting sandbox and AI commands',
		defaults: {
			name: 'Crafting',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Sandbox', value: 'sandbox' },
					{ name: 'Template', value: 'template' },
					{ name: 'AI', value: 'ai' },
				],
				default: 'sandbox',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Create From Template', value: 'createFromTemplate', description: 'Create a sandbox from a template' },
					{ name: 'Create From Repo', value: 'createFromRepo', description: 'Create a sandbox from a repo' },
					{ name: 'Describe', value: 'describe', description: 'Describe a sandbox' },
					{ name: 'List', value: 'list', description: 'List sandboxes' },
					{ name: 'Resume', value: 'resume', description: 'Resume a sandbox' },
				],
				default: 'createFromTemplate',
				displayOptions: {
					show: {
						resource: ['sandbox'],
					},
				},
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'List', value: 'list', description: 'List templates' },
					{ name: 'Describe', value: 'describe', description: 'Describe a template' },
				],
				default: 'list',
				displayOptions: {
					show: {
						resource: ['template'],
					},
				},
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Chat', value: 'chat', description: 'Run Crafting AI prompt' },
					{ name: 'Resume Session', value: 'resume', description: 'Resume an AI session' },
				],
				default: 'chat',
				displayOptions: {
					show: {
						resource: ['ai'],
					},
				},
			},
			{
				displayName: 'Sandbox Name',
				name: 'sandboxFullName',
				type: 'string',
				default: '',
				required: true,
				description: 'Full sandbox name, e.g. lab/my-sandbox',
				displayOptions: {
					show: {
						resource: ['sandbox'],
						operation: ['createFromTemplate', 'createFromRepo', 'describe', 'resume'],
					},
				},
			},
			{
				displayName: 'Template Name',
				name: 'templateFullName',
				type: 'string',
				default: '',
				required: true,
				description: 'Full template name, e.g. lab/n8n-prototype',
				displayOptions: {
					show: {
						resource: ['sandbox'],
						operation: ['createFromTemplate'],
					},
				},
			},
			{
				displayName: 'Repo URL',
				name: 'repo',
				type: 'string',
				default: '',
				required: true,
				description: 'Git repository URL',
				displayOptions: {
					show: {
						resource: ['sandbox'],
						operation: ['createFromRepo'],
					},
				},
			},
			{
				displayName: 'Workspace Name',
				name: 'workspaceName',
				type: 'string',
				default: 'app',
				description: 'Workspace name used in generated definition',
				displayOptions: {
					show: {
						resource: ['sandbox'],
						operation: ['createFromRepo'],
					},
				},
			},
			{
				displayName: 'Region',
				name: 'region',
				type: 'string',
				default: '',
				description: 'Optional region name',
				displayOptions: {
					show: {
						resource: ['sandbox'],
						operation: ['createFromTemplate', 'createFromRepo'],
					},
				},
			},
			{
				displayName: 'Template Name',
				name: 'templateFullName',
				type: 'string',
				default: '',
				required: true,
				description: 'Full template name, e.g. lab/n8n-prototype',
				displayOptions: {
					show: {
						resource: ['template'],
						operation: ['describe'],
					},
				},
			},
			{
				displayName: 'Prompt',
				name: 'prompt',
				type: 'string',
				typeOptions: {
					rows: 5,
				},
				default: '',
				required: true,
				description: 'Prompt for Crafting AI',
				displayOptions: {
					show: {
						resource: ['ai'],
						operation: ['chat'],
					},
				},
			},
			{
				displayName: 'Description',
				name: 'description',
				type: 'string',
				default: '',
				description: 'Optional session description',
				displayOptions: {
					show: {
						resource: ['ai'],
						operation: ['chat'],
					},
				},
			},
			{
				displayName: 'Resume',
				name: 'resume',
				type: 'string',
				default: '',
				description: 'Resume an AI session by ID or description',
				displayOptions: {
					show: {
						resource: ['ai'],
						operation: ['resume'],
					},
				},
			},
			{
				displayName: 'CS Command Path',
				name: 'csPath',
				type: 'string',
				default: 'cs',
				description: 'Path to cs CLI binary',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnItems: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const resource = this.getNodeParameter('resource', itemIndex) as string;
				const operation = this.getNodeParameter('operation', itemIndex) as string;
				const csPath = this.getNodeParameter('csPath', itemIndex) as string;
				let command = '';
				let input: string | undefined;

				if (resource === 'sandbox') {
					if (operation === 'createFromTemplate') {
						const sandboxFullName = this.getNodeParameter('sandboxFullName', itemIndex) as string;
						const templateFullName = this.getNodeParameter('templateFullName', itemIndex) as string;
						const region = this.getNodeParameter('region', itemIndex) as string;
						command = `${csPath} sandbox create ${sandboxFullName} --template ${templateFullName} --output-format json`;
						if (region) {
							command += ` --region ${region}`;
						}
					}
					if (operation === 'createFromRepo') {
						const sandboxFullName = this.getNodeParameter('sandboxFullName', itemIndex) as string;
						const repo = this.getNodeParameter('repo', itemIndex) as string;
						const region = this.getNodeParameter('region', itemIndex) as string;
						const workspaceName = this.getNodeParameter('workspaceName', itemIndex) as string;
						const def = buildRepoDefinition(repo, workspaceName);
						command = `${csPath} sandbox create ${sandboxFullName} --from def:- --output-format json`;
						if (region) {
							command += ` --region ${region}`;
						}
						input = def;
					}
					if (operation === 'describe') {
						const sandboxFullName = this.getNodeParameter('sandboxFullName', itemIndex) as string;
						command = `${csPath} sandbox show ${sandboxFullName} --output-format json`;
					}
					if (operation === 'list') {
						command = `${csPath} sandbox list --output-format json`;
					}
					if (operation === 'resume') {
						const sandboxFullName = this.getNodeParameter('sandboxFullName', itemIndex) as string;
						command = `${csPath} sandbox resume ${sandboxFullName} --wait --output-format json`;
					}
				}

				if (resource === 'template') {
					if (operation === 'list') {
						command = `${csPath} template list --output-format json`;
					}
					if (operation === 'describe') {
						const templateFullName = this.getNodeParameter('templateFullName', itemIndex) as string;
						command = `${csPath} template show ${templateFullName} --output-format json`;
					}
				}

				if (resource === 'ai') {
					if (operation === 'chat') {
						const prompt = this.getNodeParameter('prompt', itemIndex) as string;
						const description = this.getNodeParameter('description', itemIndex) as string;
						command = `${csPath} ai --prompt ${JSON.stringify(prompt)}`;
						if (description) {
							command += ` --description ${JSON.stringify(description)}`;
						}
					}
					if (operation === 'resume') {
						const resume = this.getNodeParameter('resume', itemIndex) as string;
						command = `${csPath} ai --resume ${JSON.stringify(resume)}`;
					}
				}

				if (!command) {
					throw new NodeOperationError(this.getNode(), 'Unsupported resource/operation', {
						itemIndex,
					});
				}

				const { exitCode, stdout, stderr } = await execWithInput(command, input);
				if (exitCode !== 0) {
					throw new NodeOperationError(this.getNode(), stderr || `Command failed: ${command}`, {
						itemIndex,
					});
				}

				const data: IDataObject = { exitCode, stdout, stderr };
				try {
					if (stdout) {
						data.result = JSON.parse(stdout);
					}
				} catch {
					// keep raw stdout if not JSON
				}

				returnItems.push({
					json: data,
					pairedItem: { item: itemIndex },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					returnItems.push({
						json: { error: (error as Error).message },
						pairedItem: { item: itemIndex },
					});
					continue;
				}
				throw error;
			}
		}

		return [returnItems];
	}
}
