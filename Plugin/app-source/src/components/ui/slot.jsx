import React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva } from "class-variance-authority";

import { cn } from "@/lib/utils"

const Slottable = ({ children, ...props }) => {
  const isSlottable = React.isValidElement(children) && children.type === Slot
  if (isSlottable) {
    return <Slot {...props}>{React.cloneElement(children.props.children)}</Slot>
  }

  return <Slot {...props}>{children}</Slot>
}

export { Slot, Slottable }
