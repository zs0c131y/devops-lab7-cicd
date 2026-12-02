'use strict';

// The same page runs in two places: behind the Node.js server (Docker
// deployments from Jenkins and GitHub Actions) and as a static site on GitHub
// Pages. With no API available it keeps tasks in localStorage instead.

const list = document.getElementById('task-list');
const form = document.getElementById('task-form');
const input = document.getElementById('task-title');
const mode = document.getElementById('mode');

const apiStore = {
  async list() {
    const res = await fetch('api/tasks');
    if (!res.ok) throw new Error('API unavailable');
    return res.json();
  },
  async add(title) {
    await fetch('api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title }),
    });
  },
  async toggle(id) {
    await fetch(`api/tasks/${id}`, { method: 'PATCH' });
  },
  async remove(id) {
    await fetch(`api/tasks/${id}`, { method: 'DELETE' });
  },
};

const localStore = {
  key: 'lab7-tasks',
  read() {
    try {
      return JSON.parse(localStorage.getItem(this.key)) || [];
    } catch {
      return [];
    }
  },
  write(tasks) {
    localStorage.setItem(this.key, JSON.stringify(tasks));
  },
  async list() {
    return this.read();
  },
  async add(title) {
    const tasks = this.read();
    const id = tasks.reduce((max, t) => Math.max(max, t.id), 0) + 1;
    tasks.push({ id, title, done: false });
    this.write(tasks);
  },
  async toggle(id) {
    this.write(this.read().map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  },
  async remove(id) {
    this.write(this.read().filter((t) => t.id !== id));
  },
};

let store = apiStore;

async function render() {
  const tasks = await store.list();
  list.replaceChildren(
    ...tasks.map((task) => {
      const li = document.createElement('li');
      li.className = task.done ? 'done' : '';

      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = task.done;
      box.setAttribute('aria-label', `Mark "${task.title}" done`);
      box.addEventListener('change', async () => {
        await store.toggle(task.id);
        render();
      });

      const title = document.createElement('span');
      title.textContent = task.title;

      const del = document.createElement('button');
      del.className = 'link';
      del.textContent = 'Delete';
      del.addEventListener('click', async () => {
        await store.remove(task.id);
        render();
      });

      li.append(box, title, del);
      return li;
    }),
  );
}

async function loadBuildInfo() {
  try {
    const info = await (await fetch('version.json')).json();
    for (const dd of document.querySelectorAll('#build-info dd')) {
      const value = info[dd.dataset.key];
      dd.textContent = value ? String(value) : '-';
    }
  } catch {
    for (const dd of document.querySelectorAll('#build-info dd')) dd.textContent = '-';
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = input.value.trim();
  if (!title) return;
  await store.add(title);
  input.value = '';
  render();
});

(async () => {
  loadBuildInfo();
  try {
    await apiStore.list();
    mode.textContent = 'Tasks are stored by the Node.js API in this container.';
  } catch {
    store = localStore;
    mode.textContent = 'Static deployment: tasks are saved in this browser only.';
  }
  render();
})();
