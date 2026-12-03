/**
 * Pure TypeScript RFC 7693 BLAKE2b implementation (zero dependencies, browser & Node).
 * Produces exact parity with hydra-db/selfgraph's 24-hex-char (dkLen: 12) content and ID digests.
 */

const MASK64 = 0xffffffffffffffffn;

const IV: readonly bigint[] = [
	0x6a09e667f3bcc908n,
	0xbb67ae8584caa73bn,
	0x3c6ef372fe94f82bn,
	0xa54ff53a5f1d36f1n,
	0x510e527fade682d1n,
	0x9b05688c2b3e6c1fn,
	0x1f83d9abfb41bd6bn,
	0x5be0cd19137e2179n
];

const SIGMA: readonly (readonly number[])[] = [
	[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
	[14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3],
	[11, 8, 12, 0, 5, 2, 15, 13, 10, 14, 3, 6, 7, 1, 9, 4],
	[7, 9, 3, 1, 13, 12, 11, 14, 2, 6, 5, 10, 4, 0, 15, 8],
	[9, 0, 5, 7, 2, 4, 10, 15, 14, 1, 11, 12, 6, 8, 3, 13],
	[2, 12, 6, 10, 0, 11, 8, 3, 4, 13, 7, 5, 15, 14, 1, 9],
	[12, 5, 1, 15, 14, 13, 4, 10, 0, 7, 6, 3, 9, 2, 8, 11],
	[13, 11, 7, 14, 12, 1, 3, 9, 5, 0, 15, 4, 8, 6, 2, 10],
	[6, 15, 14, 9, 11, 3, 0, 8, 12, 2, 13, 7, 1, 4, 10, 5],
	[10, 2, 8, 4, 7, 6, 1, 5, 15, 11, 9, 14, 3, 12, 13, 0],
	[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15],
	[14, 10, 4, 8, 9, 15, 13, 6, 1, 12, 0, 2, 11, 7, 5, 3]
];

function rotr64(x: bigint, n: bigint): bigint {
	return ((x >> n) | ((x << (64n - n)) & MASK64)) & MASK64;
}

function readU64LE(bytes: Uint8Array, offset: number): bigint {
	let value = 0n;
	for (let i = 7; i >= 0; i--) {
		value = (value << 8n) | BigInt(bytes[offset + i] ?? 0);
	}
	return value;
}

function compress(h: bigint[], block: Uint8Array, t: bigint, isLast: boolean): void {
	const m = new Array<bigint>(16);
	for (let i = 0; i < 16; i++) {
		m[i] = readU64LE(block, i * 8);
	}

	const v = new Array<bigint>(16);
	for (let i = 0; i < 8; i++) {
		v[i] = h[i]!;
		v[i + 8] = IV[i]!;
	}

	v[12] = (v[12]! ^ (t & MASK64)) & MASK64;
	v[13] = (v[13]! ^ ((t >> 64n) & MASK64)) & MASK64;
	if (isLast) {
		v[14] = ~v[14]! & MASK64;
	}

	const mix = (a: number, b: number, c: number, d: number, x: bigint, y: bigint) => {
		v[a] = (v[a]! + v[b]! + x) & MASK64;
		v[d] = rotr64(v[d]! ^ v[a]!, 32n);
		v[c] = (v[c]! + v[d]!) & MASK64;
		v[b] = rotr64(v[b]! ^ v[c]!, 24n);
		v[a] = (v[a]! + v[b]! + y) & MASK64;
		v[d] = rotr64(v[d]! ^ v[a]!, 16n);
		v[c] = (v[c]! + v[d]!) & MASK64;
		v[b] = rotr64(v[b]! ^ v[c]!, 63n);
	};

	for (let round = 0; round < 12; round++) {
		const s = SIGMA[round]!;
		mix(0, 4, 8, 12, m[s[0]!]!, m[s[1]!]!);
		mix(1, 5, 9, 13, m[s[2]!]!, m[s[3]!]!);
		mix(2, 6, 10, 14, m[s[4]!]!, m[s[5]!]!);
		mix(3, 7, 11, 15, m[s[6]!]!, m[s[7]!]!);
		mix(0, 5, 10, 15, m[s[8]!]!, m[s[9]!]!);
		mix(1, 6, 11, 12, m[s[10]!]!, m[s[11]!]!);
		mix(2, 7, 8, 13, m[s[12]!]!, m[s[13]!]!);
		mix(3, 4, 9, 14, m[s[14]!]!, m[s[15]!]!);
	}

	for (let i = 0; i < 8; i++) {
		h[i] = (h[i]! ^ v[i]! ^ v[i + 8]!) & MASK64;
	}
}

export function blake2b(input: Uint8Array, outLen = 12): Uint8Array {
	if (outLen < 1 || outLen > 64) {
		throw new RangeError(`BLAKE2b outLen must be in 1..64, got ${outLen}`);
	}

	const h = [...IV];
	h[0] = (h[0]! ^ 0x01010000n ^ BigInt(outLen)) & MASK64;

	const block = new Uint8Array(128);
	let offset = 0;

	if (input.length === 0) {
		compress(h, block, 0n, true);
	} else {
		while (offset + 128 < input.length) {
			block.set(input.subarray(offset, offset + 128));
			offset += 128;
			compress(h, block, BigInt(offset), false);
		}
		block.fill(0);
		const remaining = input.subarray(offset);
		block.set(remaining);
		compress(h, block, BigInt(input.length), true);
	}

	const out = new Uint8Array(outLen);
	for (let i = 0; i < outLen; i++) {
		const word = h[Math.floor(i / 8)]!;
		const shift = BigInt((i % 8) * 8);
		out[i] = Number((word >> shift) & 0xffn);
	}
	return out;
}

export function bytesToHex(bytes: Uint8Array): string {
	let hex = '';
	for (let i = 0; i < bytes.length; i++) {
		hex += bytes[i]!.toString(16).padStart(2, '0');
	}
	return hex;
}

export function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
	let total = 0;
	for (const chunk of chunks) total += chunk.length;
	const merged = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		merged.set(chunk, offset);
		offset += chunk.length;
	}
	return merged;
}

export function blake2bHex(input: Uint8Array, outLen = 12): string {
	return bytesToHex(blake2b(input, outLen));
}
