import { cloneElement, isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';

export interface NativeProps extends Record<string, unknown> {
  children?: ReactNode;
  games?: unknown;
}
export type NativeElement = ReactElement<NativeProps>;
export type NativeFunction = (props: NativeProps) => ReactNode;
export interface MemoType {
  $$typeof: symbol;
  type: NativeFunction;
  compare?: (previous: NativeProps, next: NativeProps) => boolean;
}

export function getNativeFunction(type: unknown): NativeFunction | undefined {
  if (typeof type === 'function') return type.prototype?.isReactComponent ? undefined : (type as NativeFunction);
  const candidate = type as MemoType;
  return candidate?.$$typeof === Symbol.for('react.memo') && typeof candidate.type === 'function'
    ? candidate.type
    : undefined;
}

/** Walk element children only; discovery never inspects DOM nodes or React fibers. */
export function mapElements(tree: ReactNode, replace: (element: NativeElement) => ReactNode): ReactNode {
  if (Array.isArray(tree)) {
    const children = tree.map((child) => mapElements(child, replace));
    return children.some((child, index) => child !== tree[index]) ? children : tree;
  }
  if (!isValidElement<NativeProps>(tree)) return tree;
  const replacement = replace(tree);
  if (replacement !== tree) return replacement;
  const children = mapElements(tree.props.children, replace);
  return children === tree.props.children ? tree : cloneElement(tree, undefined, children);
}
