# Ollama local engine deployment

This stack uses the official CPU image and joins the existing private 9Router
Docker network. The host port is bound only to `127.0.0.1`; it is not a public
API. Initial limits are 8 vCPU, 12 GiB memory, one loaded model, one parallel
request, a bounded queue of eight requests, a 4096-token context, and a
five-minute idle unload.

Models are introduced sequentially. `pull-first-model.sh` installs and probes
only `llama3.2:3b`. The remaining required models are added only after service,
resource, and live-inference validation succeeds.
