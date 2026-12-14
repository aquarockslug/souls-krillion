// Functional-Light helpers — use in moderation (AGENTS.md).
export const pipe = (...fns) => (value) => fns.reduce((result, fn) => fn(result), value);
export const compose = (...fns) => (value) => fns.reduceRight((result, fn) => fn(result), value);
export const curry = (fn, arity = fn.length) =>
	function curried(...args) {
		return args.length >= arity ? fn(...args) : (...more) => curried(...args, ...more);
	};
export const partial = (fn, ...presetArgs) => (...laterArgs) => fn(...presetArgs, ...laterArgs);
export const unary = (fn) => (value) => fn(value);
