// The list of every page on the site. The menu, the page titles and the model
// settings all come from here; to add a tool, add an entry and a matching
// file in js/tools/.
//
//   id       page name: the folder under pages/ and the file in js/tools/
//   title    shown in the menu and as the page heading
//   input    what the tool takes: 'image', 'image-corpus', 'video',
//            'audiovideo' or 'text' (text pages have kind: 'text' instead)
//   task     transformers.js pipeline task (omit when no model is used)
//   model    Hugging Face model id       (omit when no model is used)
//   dtype    form of the model used on the processor (WebAssembly): 'q8',
//            the smallest, unless stated
//   gpu      form of the model used on the graphics card (WebGPU) when the
//            browser has one: 'fp16' unless stated; false to never use it.
//            (For the 'siglip' engine, dtype and gpu may each be
//            { vision, text } to load its two halves in different forms,
//            and for 'florence' a form for each of the model's files.)
//   engine   file in js/app/engines/ that loads and runs the model
//            ('pipeline' unless stated)
//   segmenter  a second Hugging Face model id, for the 'grounded' engine
//   options  extra arguments passed to the model with every input
//   starter  the input run automatically once the model has loaded: a name
//            from STARTERS in js/app/inputs.js, or an example collection and
//            set such as 'met/long'
//   precomputed  true when the tool can reuse results stored in a .json
//            file that comes with an example or is uploaded with the images
//   stored   false when no results for the examples are kept in stored/
//            (js/app/stored.js), or the script that makes them when it is
//            not tests/store.js
//   upload   false when the page takes no files, only its examples
//   note     a line shown under the buttons
//   longSets false to leave the long example sets out of the example list:
//            for tools that show a result on every image, where a large
//            set adds little and its stored results would be very large
//   examples restricts the example list to these keys of info/examples.json
//   notebook file in notebooks/ that shows how to do the same in Python;
//            the 'Python' tag opens it in Google Colab
//   python   for pages that have no notebook yet: page of the older Python
//            tutorial site linked from the 'Python' tag instead

const PYTHON = 'https://distantviewing.org/dvscripts/';

// Colab opens a notebook straight from GitHub when given its place there.
const COLAB =
  'https://colab.research.google.com/github/distant-viewing/dvexplorer/blob/main/notebooks/';

// SigLIP 2, used by the Embedding and Zero-Shot pages. Its image half gives
// wrong numbers at half precision on a graphics card and in its smallest
// form anywhere (their likeness to the true embeddings is 0.57 and 0.74,
// where 1 is identical), so it is loaded in forms that agree with the
// embeddings stored with the examples.
const SIGLIP = {
  engine: 'siglip',
  model: 'onnx-community/siglip2-base-patch16-224-ONNX',
  dtype: 'fp16',
  gpu: { vision: 'fp32', text: 'fp16' },
};

export const SECTIONS = [
  {
    title: 'General',
    icon: 'fa-eye',
    pages: [
      { id: 'welcome', title: 'Welcome', kind: 'text', numbered: false },
      { id: 'started', title: 'Getting Started', kind: 'text' },
      { id: 'moreinfo', title: 'Further Resources', kind: 'text' },
      { id: 'citation', title: 'Citation + Funding', kind: 'text' },
    ],
  },
  {
    title: 'Image',
    icon: 'fa-image',
    pages: [
      {
        id: 'metrics',
        title: 'Brightness + Hue',
        input: 'image-corpus',
        starter: 'met/long',
        python: 'tutorial-digital-images.html',
      },
      {
        id: 'color',
        title: 'Color',
        input: 'image-corpus',
        starter: 'met/long',
        python: 'tutorial-digital-images.html',
      },
      {
        id: 'classify',
        title: 'Image Classification',
        input: 'image',
        task: 'image-classification',
        model: 'Xenova/convnextv2-tiny-22k-224',
        // at half precision its answers on a graphics card are wrong, and
        // its smallest form is less accurate
        dtype: 'fp16',
        gpu: 'fp32',
        starter: 'shepherdCropped',
        python: 'classification.html',
      },
      {
        id: 'object',
        title: 'Object Detection',
        input: 'image',
        engine: 'detector',
        model: 'onnx-community/dfine_m_obj2coco-ONNX',
        // at half precision it finds nothing on a graphics card
        dtype: 'fp16',
        gpu: 'fp32',
        // every box the model is at all sure of; the page's slider chooses
        // which of them are shown
        options: { threshold: 0.05 },
        starter: 'shepherd',
        python: 'object.html',
      },
      {
        id: 'heads',
        title: 'Head Detection',
        input: 'image',
        engine: 'yolo',
        model: 'distant-viewing/yolo26l-heads-ONNX',
        // the smaller form misses heads and is no faster
        dtype: 'fp16',
        options: { threshold: 0.05 },
        starter: 'shepherd',
        notebook: 'dvexplorer-image-heads.ipynb',
      },
      {
        id: 'depth',
        title: 'Depth Estimation',
        input: 'image',
        task: 'depth-estimation',
        model: 'onnx-community/depth-anything-v2-small-ONNX',
        starter: 'shepherd',
        longSets: false,
        python: 'depth.html',
      },
      {
        id: 'segment',
        title: 'Image Segmentation',
        input: 'image',
        task: 'image-segmentation',
        model: 'Xenova/segformer-b2-finetuned-ade-512-512',
        longSets: false,
        // its smallest form loses much of the detail, and at half precision
        // on a graphics card some segments shift
        dtype: 'fp16',
        gpu: 'fp32',
        starter: 'shepherd',
        python: 'segment.html',
      },
      {
        id: 'embed',
        title: 'Embedding',
        input: 'image-corpus',
        ...SIGLIP,
        task: 'image-embedding',
        starter: 'met/long',
        precomputed: true,
        python: 'embed.html',
      },
    ],
  },
  {
    title: 'Multimodal',
    icon: 'fa-pen-nib',
    pages: [
      {
        id: 'zeroshot',
        title: 'Zero-Shot Model',
        input: 'image-corpus',
        ...SIGLIP,
        task: 'image-text-embedding',
        starter: 'met/long',
        precomputed: true,
        python: 'zeroshot.html',
      },
      {
        id: 'find',
        title: 'Find Anything',
        input: 'image',
        engine: 'grounded',
        model: 'onnx-community/grounding-dino-tiny-ONNX',
        segmenter: 'onnx-community/sam2.1-hiera-tiny-ONNX',
        longSets: false,
        starter: 'shepherd',
      },
      {
        id: 'caption',
        title: 'Image Caption',
        input: 'image',
        engine: 'florence',
        model: 'onnx-community/Florence-2-base-ft',
        longSets: false,
        // the half-precision form of the part that writes does not load
        gpu: {
          vision_encoder: 'fp16',
          embed_tokens: 'fp16',
          encoder_model: 'fp16',
          decoder_model_merged: 'fp32',
        },
        starter: 'shepherd',
        python: 'caption.html',
      },
    ],
  },
  {
    title: 'Video + Audio',
    icon: 'fa-video',
    pages: [
      {
        id: 'shotboundary',
        title: 'Shot Boundary',
        input: 'video',
        // The page shows shots that were found ahead of time with the
        // Python module dvt (tests/shots.py); it works nothing out itself.
        stored: 'tests/shots.py',
        upload: false,
        examples: ['blackjournal', 'women', 'taskmaster', 'sotu', 'macron'],
        note: 'This page shows shots found ahead of time in the example ' +
          'videos. It cannot look for shots in your own files: for that, ' +
          'we recommend the Python code linked above.',
        python: 'shot.html',
      },
      {
        id: 'transcription',
        title: 'Transcription',
        input: 'audiovideo',
        task: 'automatic-speech-recognition',
        model: 'onnx-community/whisper-small_timestamped',
        examples: ['mctv', 'blackjournal', 'women', 'taskmaster', 'sotu', 'macron'],
        python: 'transcription.html',
      },
      {
        id: 'diarization',
        title: 'Diarization',
        input: 'audiovideo',
        engine: 'diarization',
        model: 'onnx-community/pyannote-segmentation-3.0',
        examples: ['mctv', 'blackjournal', 'women', 'taskmaster', 'sotu', 'macron'],
        python: 'diarization.html',
      },
    ],
  },
  {
    title: 'Text',
    icon: 'fa-book',
    pages: [
      {
        id: 'sentiment',
        title: 'Sentiment Analysis',
        input: 'text',
        task: 'sentiment-analysis',
        model: 'Xenova/distilbert-base-uncased-finetuned-sst-2-english',
        starter: 'movieQuote',
        examples: ['afi', 'sotu-text', 'amazon', 'macron-text'],
        python: 'sentiment.html',
      },
      {
        id: 'stars',
        title: 'Review Prediction',
        input: 'text',
        task: 'sentiment-analysis',
        model: 'Xenova/bert-base-multilingual-uncased-sentiment',
        options: { top_k: 5 },
        starter: 'movieReview',
        examples: ['afi', 'sotu-text', 'amazon', 'macron-text'],
        python: 'review.html',
      },
      {
        id: 'toxic',
        title: 'Comment Labels',
        input: 'text',
        task: 'sentiment-analysis',
        model: 'Xenova/toxic-bert',
        options: { top_k: 5 },
        starter: 'movieQuote',
        examples: ['afi', 'sotu-text', 'amazon', 'macron-text'],
        python: 'comment.html',
      },
      {
        id: 'mask',
        title: 'Text Mask',
        input: 'text',
        task: 'fill-mask',
        model: 'answerdotai/ModernBERT-base',
        // At half precision on a graphics card its answers are nonsense,
        // and at full precision it is a 600 MB download. On the processor
        // it takes under a tenth of a second for a sentence.
        dtype: 'fp16',
        gpu: false,
        starter: 'movieQuoteMasked',
        examples: ['afimask'],
        python: 'mask.html',
      },
    ],
  },
];

// Fill in the derived fields: the section number ('2.3'), the full title
// ('2.3 Image Classification') and the complete Python link (a notebook
// in Colab when the page has one).
SECTIONS.forEach((section, sectionIndex) => {
  let count = 0;
  for (const page of section.pages) {
    if (page.numbered !== false) {
      count += 1;
      page.number = `${sectionIndex + 1}.${count}`;
    }
    page.label = page.number ? `${page.number} ${page.title}` : page.title;
    page.kind ??= 'tool';
    page.dtype ??= 'q8';
    page.gpu ??= 'fp16';
    if (page.notebook) page.python = COLAB + page.notebook;
    else if (page.python) page.python = PYTHON + page.python;
  }
});

export const PAGES = SECTIONS.flatMap((section) => section.pages);

export const findPage = (id) => PAGES.find((page) => page.id === id);
