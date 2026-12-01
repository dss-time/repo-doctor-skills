# Language safety index

Determine the touched file types and verify the owning component from its nearest manifest, build rules and imports. Open only the matching numbered sections below once the paths are known. For mixed repositories, map each touched path to its component. Review only applicable callers and trust boundaries.

| File or component | Sections to read |
| --- | --- |
| JS, TS, browser, Node, Electron | 1 |
| Python and Python web runtimes | 2 |
| Java, Kotlin, C# and native interop | 3 |
| Go | 4 |
| Rust | 5 |
| C, C++ or native FFI | 6 |
| Device, MCU or firmware | 7 |

## 1. JavaScript / TypeScript

Server-side authorization, injection, prototype pollution, path containment, async races, runtime validation despite static types. No manual free, pointer ownership or C integer-overflow checklist for pure JS; inspect native addons separately.

Browser changes may require DOM/XSS, origin and storage checks. Node changes may require filesystem, process and network checks. Electron changes may require IPC sender/payload validation and preload/context isolation. Validate external inputs at runtime.

## 2. Python

Parameterized queries, unsafe deserialization, command construction, path handling, authorization and concurrency. No manual memory-management checklist for pure Python.

For web code, inspect actual ORM, query APIs, escaping, middleware and deployment configuration.

## 3. Java / .NET

Object authorization, deserialization, process execution, resource disposal, concurrency and framework security configuration; native interop is a separate boundary.

Verify framework/version and actual security middleware before drawing authorization conclusions.

## 4. Go

Slice bounds, error handling, goroutine races, cancellation and resource lifetime; pointer arithmetic checks only for unsafe/cgo boundaries.

## 5. Rust

Authorization and logic remain relevant in safe Rust. Review unsafe/FFI invariants, ownership across boundaries and concurrency where present; do not assume safe Rust proves application security.

## 6. C / C++

Buffer sizes, integer conversions/overflow before allocation or copy, ownership, lifetime, use-after-free, double-free, undefined behavior and concurrency. Suggest compiler diagnostics/sanitizers only for supported, authorized environments.

## 7. Embedded / firmware

Add ISR, DMA, RTOS, watchdog, timing and hardware fail-safe checks only when those mechanisms exist. Never flash or actuate hardware merely to validate a review.

## Shared boundaries

Common invariants include least privilege, trusted authorization, validated input before effects, confidentiality and fail-closed behavior. The concrete evidence and tests differ by language. Missing tools or hardware mean unverified coverage, not a clean result.

For relevant changes, identify authentication, object/tenant authorization, attacker-controlled data reaching sensitive sinks, secrets, filesystem/network/process boundaries and privileged or destructive effects. Carry supported security risks into the existing coordination risk/evidence contract; absence of a keyword is not absence of risk. Routine nonsecurity work does not automatically become a full security audit. Keep explicit-only security review invocation and existing permissions unchanged.
