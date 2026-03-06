#!/usr/bin/env node

/**
 * OpenClaw integration helper:
 *   node scripts/openclaw-add-task.js '{"title":"买咖啡","type":"todo"}'
 *   echo '{"title":"主任务","subtasks":[{"title":"子任务1"}]}' | node scripts/openclaw-add-task.js
 */

const fs = require('fs');

function usage() {
  console.log('Usage: node scripts/openclaw-add-task.js <json_payload_optional>');
  process.exit(1);
}

async function readInput() {
  if (process.argv[2]) {
    return process.argv[2];
  }

  const stdin = fs.readFileSync(0, 'utf8').trim();
  if (stdin) return stdin;
  usage();
}

async function main() {
  const raw = await readInput();
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch (err) {
    console.error('Invalid JSON payload');
    process.exit(1);
  }

  const baseUrl = process.env.OPENCLAW_TODO_BASE_URL || 'http://127.0.0.1:3001';
  const token = process.env.OPENCLAW_TOKEN;

  if (!token) {
    console.error('Missing OPENCLAW_TOKEN env');
    process.exit(1);
  }

  const res = await fetch(`${baseUrl}/api/openclaw/tasks`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-openclaw-token': token,
    },
    body: JSON.stringify(payload),
  });

  const text = await res.text();
  if (!res.ok) {
    console.error(`Failed (${res.status}): ${text}`);
    process.exit(1);
  }

  console.log(text);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
