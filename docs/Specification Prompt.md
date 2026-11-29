# Project: Visual guide to LLM inference internals

A web-based tutorial on the KV-cache, batching, quantization (INT8/INT4), speculative decoding and context length. The tutorial should show the trade-off between latency and memory usage for each technique, using measured data from well-grounded, repeatable experiments ran offline using a small, local model that is selected beforehand. In the tutorial, anything not measured and only inferred from available data (e.g., extrapolation of measurements to larger models as an example) should be annotated so.

## Experiments technology stack

Either or both of llama.cpp and Hugging Face Transformers. For experiments, the available hardware on the development machine is a Ryzen 5 9600X, 32 GB or RAM, and an RX 9070 XT with 16 GB of VRAM.

## Site technology stack

The stack should adhere to the following requirements, balancing relevant aspects as per the concretely planned design:
- Light-weight, both in terms of loading and operation
- Stable and well-designed
- Easily mobile optimizable end result
- Provide a high degree of freedom regarding animations without compromising performance

## Setup

- Downloading dependencies and setting the application and the experiments up locally should be easy, whether the target machine has Windows, Linux or MacOS installed on it.
- Experiments should be able to run on CPU and GPU at least.
- One-button launch of debugging should be possible in VSCode.

## UI

- Clean, non-cluttered, but still providing easy access to any setting and tool that the user might need.
- Light and dark theme, both with a color scheme that is easy on the eyes and would not confuse people with color blindness. If the latter is not possible for some reason, provide a color-blind mode for both themes.

## Tutorial sections

Use clean, animated visualizations focused on relevant aspects in a way that would help build intuition for the underlying mechanisms and the differences the approaches make. Provide definitions and concise but complete explanations during animations with a non-disruptive but attention drawing way. using pauses and directed notes.

The tutorials should be freely traversible, offering interactive elements to look at the effect of different configurations. There also should be a "slideshow"/"cinematic" mode with a configurable speed, that guides the user through the entirety of the topics without requiring input, using the same interface as the regular mode. For this mode, provide a set of speed options, along with one for setting a custom speed. Make the visuals fit to both modes in a way that would maximize the quality of the experience, irrespective of what mode the user chooses.

For certain sections, optional "side-quests" should be available. (These are marked in the descriptions as to what they are.) These should normally be skipped in "cinematic" mode, but there should be a brief time window during which a single button press (SPACE) should enter them.

### Context length

Using a sample sentence, shows tokenization, the main reason for why it's used in the way it is with modern language models. As an optional "side-quest", briefly introduces the most common methods, along with their advantages and drawbacks. Then describe context, how the model processes it, and the implications of a growing context length.

### KV-cache

Connects to the "Context length" tutorial. After tokenization, follows with token embedding, then the projection to the Q, K, and V matrices, easing into KV-caching.

### Quantization

A natural continuation of the size-reduction-motivated part of the tutorial. Uses visual transformation of intervals to show how representations and calculations during inference change. As an optional "side-quest", introduces 2 different types of quantization processes.

### Speculative decoding

Shows in a step-by-step fashion how the speculative decoding process works, and what happens in different outcome scenarios (e.g., when it fails).

### Batching

Shows the most common batching techniques: static, dynamic, continuous and ragged.

## Deployment

The tutorial has to be hostable on GitHub Pages.