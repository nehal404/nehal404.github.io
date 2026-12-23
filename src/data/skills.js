// Toolkit: skills grouped by what they're for. Each tool lists the projects it was used
// in (titles must match src/data/projects.js exactly, so the "Open" buttons work) and an
// optional one-line `note` with evidence. Facts come from the CV; keep them in sync.

export const TOOLKIT = {
  index: '05',
  label: 'Toolkit',
  title: 'The tools behind <em class="serif-accent">the work</em>.',
  hint: 'Pick any tool to see where I used it.',
  start: 'Groq LLMs', // picked when the section first shows (desktop)
  groups: [
    {
      name: 'Automation & agents',
      line: 'Workflows and agents that run business processes end to end.',
      tools: [
        { name: 'n8n', projects: ['AI Automation'] },
        { name: 'Make', projects: ['AI Automation'] },
        { name: 'Zapier', projects: ['AI Automation'] },
        { name: 'LangChain', projects: ['AI Automation'] },
        { name: 'LangGraph', projects: ['AI Automation'] },
        { name: 'APIs & webhooks', projects: ['AI Automation', 'This portfolio'] },
        { name: 'Google Workspace', projects: ['AI Automation'] },
        { name: 'Airtable', projects: ['AI Automation'] },
        { name: 'Tool-calling agents', projects: ['This portfolio', 'AI Automation'], note: 'Halo, the agent on this site, opens projects, checks role fit and takes messages.' },
      ],
    },
    {
      name: 'LLMs & retrieval',
      line: 'Language models that read, match and explain, grounded in real data.',
      tools: [
        { name: 'OpenAI API', projects: ['AI Automation'] },
        { name: 'Claude API', projects: ['AI Automation'] },
        { name: 'Groq LLMs', projects: ['AI Recruitment Automation', 'This portfolio'], note: 'Structured CV extraction, the mock interviewer and Halo all run on Groq.' },
        { name: 'RAG', projects: ['AI Recruitment Automation'] },
        { name: 'Sentence-Transformers', projects: ['AI Recruitment Automation'], note: 'Embeddings for the hybrid candidate matching.' },
        { name: 'BM25', projects: ['AI Recruitment Automation'], note: 'Keyword half of the hybrid search.' },
        { name: 'Fairlearn', projects: ['AI Recruitment Automation'], note: 'The 4/5ths bias audit on every shortlist.' },
      ],
    },
    {
      name: 'Computer vision & deep learning',
      line: 'Models that see: diagnosis, detection and segmentation, from lab to edge.',
      tools: [
        { name: 'PyTorch', projects: ['RoboDoc'] },
        { name: 'TensorFlow', projects: ['RoboDoc'] },
        { name: 'YOLO11', projects: ['RoboDoc', 'Orion AI'], note: 'RoboDoc’s image models, and Orion’s strawberry detector (87.8% mAP@0.5).' },
        { name: 'OpenCV', projects: ['RoboDoc', 'Orion AI'] },
        { name: 'SAM', projects: ['RoboDoc'], note: 'Pretrained SAM models, used in RoboDoc-S on surgical video.' },
        { name: 'Data augmentation', projects: ['RoboDoc'], note: '120,000+ medical images across 105 classes.' },
        { name: 'Dataset building', projects: ['Orion AI', 'RoboDoc'], note: 'Scripts that merge, relabel, balance and split public datasets.' },
      ],
    },
    {
      name: 'Software & deployment',
      line: 'Shipping it: apps, APIs and models running where people use them.',
      tools: [
        { name: 'Python', projects: ['AI Automation', 'AI Recruitment Automation', 'RoboDoc', 'Orion AI', 'PolliBotics', 'MNN-Slicer'] },
        { name: 'FastAPI', projects: ['AI Recruitment Automation'] },
        { name: 'Next.js', projects: ['AI Recruitment Automation'] },
        { name: 'JavaScript', projects: ['This portfolio'] },
        { name: 'WebGL', projects: ['This portfolio'] },
        { name: 'Flutter', projects: ['RoboDoc'], note: 'The RoboDoc mobile app.' },
        { name: 'Docker', projects: ['AI Recruitment Automation'] },
        { name: 'Edge deployment', projects: ['RoboDoc'], note: 'The RoboDoc models run on the phone and in the browser.' },
      ],
    },
    {
      name: 'Hardware & prototyping',
      line: 'Building the physical thing too: robots, sensors and printers.',
      tools: [
        { name: 'Robotics', projects: ['PolliBotics'] },
        { name: 'ESP32', projects: ['Smart Collar'] },
        { name: 'Arduino', projects: ['Smart Collar', 'PolliBotics'] },
        { name: 'Hardware integration', projects: ['Oxygreen'] },
        { name: 'Blender', projects: ['Oxygreen'] },
        { name: '3D printing', projects: ['Oxygreen', 'MNN-Slicer'] },
        { name: 'Bioprinting', projects: ['MNN-Slicer'], note: 'A G-code-free slicer that turns a picture into print paths.' },
      ],
    },
  ],
};
