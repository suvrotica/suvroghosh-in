/**
 * Dedicated Web Worker running SelfGraph chunking, local NLP extraction,
 * DefaultResolver deduplication, and Louvain community detection off the main thread.
 */

import { generateKnowledgeGraph } from './knowledgeGraphGenerator';
import type { GenerationOptions, GenerationProgress, KnowledgeGraphResult } from './types';

export interface WorkerRequestMessage {
	readonly jobId: number;
	readonly text: string;
	readonly fileName: string;
	readonly options: Partial<GenerationOptions>;
}

export type WorkerResponseMessage =
	| {
			readonly jobId: number;
			readonly kind: 'progress';
			readonly progress: GenerationProgress;
	  }
	| {
			readonly jobId: number;
			readonly kind: 'result';
			readonly result: KnowledgeGraphResult;
	  }
	| {
			readonly jobId: number;
			readonly kind: 'error';
			readonly error: string;
			readonly code?: string;
	  };

self.onmessage = (event: MessageEvent<WorkerRequestMessage>) => {
	const { jobId, text, fileName, options } = event.data;
	try {
		const result = generateKnowledgeGraph(text, fileName, options, (progress) => {
			const msg: WorkerResponseMessage = { jobId, kind: 'progress', progress };
			self.postMessage(msg);
		});
		const done: WorkerResponseMessage = { jobId, kind: 'result', result };
		self.postMessage(done);
	} catch (err) {
		const failed: WorkerResponseMessage = {
			jobId,
			kind: 'error',
			error: err instanceof Error ? err.message : 'Unable to process this document.',
			...(err && typeof err === 'object' && 'code' in err && typeof err.code === 'string'
				? { code: err.code }
				: {})
		};
		self.postMessage(failed);
	}
};
