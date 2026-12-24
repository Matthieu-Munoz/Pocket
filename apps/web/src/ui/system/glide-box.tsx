"use client";

import { Component, createRef, type ReactNode } from "react";
import { glideHeight } from "./glide-height";

/**
 * Around words that the person's choice makes longer or shorter: when they
 * change (`is`), their room opens or closes from where it is, so what is
 * under them doesn't jump. Reduced motion, or out of sight: at once.
 *
 * A class: only `getSnapshotBeforeUpdate` sees the height just before.
 */
export class GlideBox extends Component<{
  is: string;
  className?: string;
  children: ReactNode;
}> {
  private box = createRef<HTMLDivElement>();
  private play: Animation | undefined;

  override getSnapshotBeforeUpdate(prev: { is: string }): number {
    return prev.is === this.props.is
      ? 0
      : (this.box.current?.offsetHeight ?? 0);
  }

  override componentDidUpdate(_: unknown, __: unknown, from: number) {
    const box = this.box.current;
    if (!from || !box) return;
    this.play?.cancel();
    this.play = glideHeight(box, from, true);
  }

  override componentWillUnmount() {
    this.play?.cancel();
  }

  override render() {
    return (
      <div ref={this.box} className={this.props.className}>
        {this.props.children}
      </div>
    );
  }
}
