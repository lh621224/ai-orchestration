(function () {
  'use strict';

  var STORAGE_KEY = 'minimal-todo.v1';

  var form = document.getElementById('todo-form');
  var input = document.getElementById('todo-input');
  var countEl = document.getElementById('todo-count');
  var listEl = document.getElementById('todo-list');

  // 若 HTML 尚未就绪 / 缺少约定元素，不抛错、不静默造假：直接停止初始化。
  if (!form || !input || !countEl || !listEl) {
    return;
  }

  var todos = [];

  function generateId() {
    // 稳定位：不以正文或下标作删除键，每条生成唯一 ID。
    if (typeof crypto !== 'undefined' && crypto.randomUUID) {
      return crypto.randomUUID();
    }
    return 'todo-' + Date.now().toString(36) + '-' +
      Math.floor(Math.random() * 1000000000).toString(36);
  }

  // 生成一个不在 usedIds 中的唯一 ID：极端情况下（随机碰撞）重试，
  // 直到不重复为止。usedIds 为已保留的 ID 数组。
  function generateUniqueId(usedIds) {
    var id = generateId();
    while (usedIds.indexOf(id) !== -1) {
      id = generateId();
    }
    return id;
  }

  function showStorageError(message) {
    var banner = document.getElementById('storage-error');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'storage-error';
      banner.setAttribute('role', 'alert');
      if (document.body) {
        document.body.insertBefore(banner, document.body.firstChild);
      }
    }
    // 提示文字同样用 textContent，避免把错误信息当 HTML 解析。
    banner.textContent = message;
  }

  function loadTodos() {
    var raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      showStorageError('存储读取失败：' + e.message + '。当前会话仍可正常使用，刷新后数据可能无法保留。');
      return [];
    }
    if (raw === null || raw === '') {
      return [];
    }
    var parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      showStorageError('存储数据已损坏，无法读取：' + e.message + '。当前会话仍可正常使用，刷新后数据可能无法保留。');
      return [];
    }
    if (!Array.isArray(parsed)) {
      return [];
    }
    // 只接受结构合法的条目；非法条目丢弃，不让坏数据阻断启动。
    var valid = parsed.filter(function (item) {
      return item && typeof item.id === 'string' && item.id !== '' &&
        typeof item.text === 'string' && typeof item.done === 'boolean';
    }).map(function (item) {
      return { id: item.id, text: item.text, done: item.done };
    });
    // 重复 ID 去重：第一次出现的 ID 保持不变；重复出现的后一条及
    // 之后的记录重新分配新的唯一 ID，保留其正文、顺序和完成状态。
    // 新 ID 必须与所有已保留的 ID 都不重复。
    var seenIds = [];
    valid.forEach(function (item) {
      if (seenIds.indexOf(item.id) !== -1) {
        item.id = generateUniqueId(seenIds);
      }
      seenIds.push(item.id);
    });
    return valid;
  }

  function saveTodos() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
    } catch (e) {
      showStorageError('存储保存失败：' + e.message + '。当前会话仍可正常使用，刷新后数据可能无法保留。');
    }
  }

  function updateCount() {
    // 每次都从当前列表重算，不维护独立的计数变量。
    var remaining = todos.filter(function (todo) {
      return !todo.done;
    }).length;
    countEl.textContent = '未完成 ' + remaining + ' 条';
  }

  function createTodoElement(todo) {
    var item = document.createElement('li');
    item.dataset.id = todo.id;
    if (todo.done) {
      item.classList.add('is-complete');
    }

    var checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = todo.done;
    checkbox.setAttribute('aria-label', '完成状态');
    checkbox.addEventListener('change', function () {
      toggleTodo(todo.id);
    });

    var text = document.createElement('span');
    text.className = 'todo-text';
    // 纯文本渲染：只用 textContent，禁止 innerHTML 渲染待办正文。
    // 含 HTML 标签或脚本的文字只会按字面显示，不会生成对应元素。
    text.textContent = todo.text;

    var deleteButton = document.createElement('button');
    deleteButton.type = 'button';
    deleteButton.textContent = '删除';
    deleteButton.addEventListener('click', function () {
      deleteTodo(todo.id);
    });

    item.appendChild(checkbox);
    item.appendChild(text);
    item.appendChild(deleteButton);
    return item;
  }

  function renderTodos() {
    while (listEl.firstChild) {
      listEl.removeChild(listEl.firstChild);
    }
    todos.forEach(function (todo) {
      listEl.appendChild(createTodoElement(todo));
    });
  }

  function refresh() {
    saveTodos();
    renderTodos();
    updateCount();
  }

  function toggleTodo(id) {
    todos.forEach(function (todo) {
      if (todo.id === id) {
        todo.done = !todo.done;
      }
    });
    refresh();
  }

  function deleteTodo(id) {
    // 按稳定 ID 删除，只影响所选条目；同名条目 ID 不同，互不影响。
    todos = todos.filter(function (todo) {
      return todo.id !== id;
    });
    refresh();
  }

  function addTodo(rawText) {
    // 空白过滤：String.prototype.trim() 会去掉半角空格、全角空格
    // （U+3000）等空白字符；空串 / 纯空白不新增，调用方不清空输入框
    // 之外，列表、存储、计数均保持不变。
    var text = typeof rawText === 'string' ? rawText.trim() : '';
    if (text === '') {
      return false;
    }
    // 新增时也校验生成的 ID 不与现有记录重复，极端情况下重试。
    var existingIds = todos.map(function (todo) {
      return todo.id;
    });
    todos.push({ id: generateUniqueId(existingIds), text: text, done: false });
    refresh();
    return true;
  }

  form.addEventListener('submit', function (event) {
    event.preventDefault();
    var added = addTodo(input.value);
    if (added) {
      input.value = '';
    }
    if (typeof input.focus === 'function') {
      input.focus();
    }
  });

  // 启动：先读存储，再按显示顺序渲染并重算计数。
  todos = loadTodos();
  renderTodos();
  updateCount();
})();
