// C interface of ios/engine/src/lib.rs (libgcp_engine.a).
#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>

/// kind: 1 = output, 2 = error text, 3 = exit (the code, as text). Called from the engine's threads.
typedef void (*gcp_engine_callback)(int32_t id, int32_t kind, const uint8_t *data, size_t length);

bool gcp_engine_start(int32_t id, const char *args, gcp_engine_callback emit);
bool gcp_engine_write(int32_t id, const uint8_t *data, size_t length);
void gcp_engine_close(int32_t id);
void gcp_engine_kill(int32_t id, gcp_engine_callback emit);
