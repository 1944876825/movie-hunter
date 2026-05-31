import { useState, useCallback, useMemo } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';
import { keymap } from '@codemirror/view';
import api from '../api';

export default function CrawlerEditor({ crawler, onSave, onClose }) {
  const isNew = !crawler.id;
  const [form, setForm] = useState({
    id: crawler.id || '',
    name: crawler.name || '',
    language: crawler.language || 'javascript',
    providers: crawler.providers || '',
    description: crawler.description || '',
    script: crawler.script || '',
  });
  const [saving, setSaving] = useState(false);
  const [testInput, setTestInput] = useState(
    crawler.providers
      ? JSON.stringify({ action: 'search', keyword: '测试', provider: (typeof crawler.providers === 'string' ? crawler.providers.split(',')[0] : crawler.providers?.[0]) || '' }, null, 2)
      : JSON.stringify({ action: 'search', keyword: '测试', provider: '' }, null, 2)
  );
  const [testOutput, setTestOutput] = useState('');
  const [testError, setTestError] = useState('');
  const [testStderr, setTestStderr] = useState('');
  const [testStatus, setTestStatus] = useState('idle');
  const [testDuration, setTestDuration] = useState(0);

  const update = (key, value) => setForm(f => ({ ...f, [key]: value }));

  const cmExtensions = useMemo(() => {
    const saveKeymap = keymap.of([
      { key: 'Mod-s', run: () => { handleSave(); return true; } },
      { key: 'Mod-Enter', run: () => { handleTest(); return true; } },
    ]);
    if (form.language === 'python') return [python(), saveKeymap];
    return [javascript(), saveKeymap];
  }, [form.language]);

  const lineCount = form.script ? form.script.split('\n').length : 1;

  const handleSave = async () => {
    if (!form.name) return;
    setSaving(true);
    try {
      await onSave(isNew ? form : { ...form, id: crawler.id });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    if (isNew) return;
    setTestStatus('running');
    setTestOutput('');
    setTestError('');
    setTestStderr('');
    setTestDuration(0);

    try {
      let input;
      try {
        input = JSON.parse(testInput);
      } catch {
        setTestStatus('failed');
        setTestError('JSON 格式无效');
        return;
      }

      const data = await api('POST', `/api/crawlers/${crawler.id}/test`, input);
      setTestOutput(data.output || '');
      setTestStderr(data.stderr || '');
      setTestError(data.error || '');
      setTestDuration(data.duration || 0);
      setTestStatus(data.success ? 'success' : 'failed');
    } catch (e) {
      setTestStatus('failed');
      setTestError(e.message);
    }
  };

  // Global hotkeys
  const handleKeyDown = useCallback((e) => {
    // Ctrl/Cmd + S to save (only when not focused on CodeMirror)
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'textarea' || tag === 'input' || e.target.closest('.cm-editor')) return;
      e.preventDefault();
      handleSave();
    }
  }, [handleSave]);

  // Register global hotkey
  useState(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  });

  const statusConfig = {
    idle: { label: '就绪', color: 'text-gray-500', icon: '○' },
    running: { label: '运行中...', color: 'text-yellow-400', icon: '◉' },
    success: { label: '成功', color: 'text-green-400', icon: '✓' },
    failed: { label: '失败', color: 'text-red-400', icon: '✗' },
  };
  const status = statusConfig[testStatus];

  return (
    <div className="crawler-editor-overlay" onKeyDown={handleKeyDown}>
      {/* Header */}
      <div className="crawler-editor-header">
        <div className="flex items-center gap-1.5">
          <button className="btn-secondary px-2 py-1.5 rounded-lg text-sm text-gray-300 flex items-center gap-1" onClick={onClose}>
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
            <span className="hidden sm:inline">返回</span>
          </button>
          <div className="h-5 w-px bg-dark-500" />
          <h2 className="text-white font-semibold text-sm sm:text-base truncate">{isNew ? '添加爬虫' : `编辑: ${form.name || crawler.name || crawler.id}`}</h2>
        </div>
        <div className="flex items-center gap-1.5">
          {!isNew && (
            <button
              className={`btn-secondary px-2 py-1.5 rounded-lg text-xs sm:text-sm flex items-center gap-1 ${testStatus === 'running' ? 'text-yellow-400' : 'text-green-400'}`}
              onClick={handleTest}
              disabled={testStatus === 'running'}
            >
              {testStatus === 'running' && <span className="spinner w-3 h-3 border-2" />}
              ▶ <span className="hidden sm:inline">运行测试</span>
            </button>
          )}
          <button className="btn-primary px-2.5 py-1.5 rounded-lg text-xs sm:text-sm text-white flex items-center gap-1" onClick={handleSave} disabled={saving}>
            {saving && <span className="spinner w-3 h-3 border-2" />}
            {saving ? <span className="hidden sm:inline">保存中...</span> : <span className="hidden sm:inline">保存</span>}
            {!saving && <span className="sm:hidden">保存</span>}
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="crawler-editor-body">
        {/* Left sidebar - metadata */}
        <div className={`crawler-editor-sidebar${isNew ? ' mobile-visible' : ''}`}>
          <div className="sidebar-section">
            <label className="sidebar-label">名称</label>
            <input type="text" className="sidebar-input" placeholder="爬虫名称"
              value={form.name} onChange={e => update('name', e.target.value)} />
          </div>
          {isNew && (
            <div className="sidebar-section">
              <label className="sidebar-label">ID</label>
              <input type="text" className="sidebar-input" placeholder="唯一标识"
                value={form.id} onChange={e => update('id', e.target.value)} />
            </div>
          )}
          <div className="sidebar-section">
            <label className="sidebar-label">语言</label>
            <select className="sidebar-select" value={form.language}
              onChange={e => update('language', e.target.value)}>
              <option value="javascript">JavaScript</option>
              <option value="python">Python</option>
            </select>
          </div>
          <div className="sidebar-section">
            <label className="sidebar-label">支持来源</label>
            <input type="text" className="sidebar-input" placeholder="quark,ali,baidu"
              value={form.providers} onChange={e => update('providers', e.target.value)} />
          </div>
          <div className="sidebar-section">
            <label className="sidebar-label">描述</label>
            <input type="text" className="sidebar-input" placeholder="描述信息"
              value={form.description} onChange={e => update('description', e.target.value)} />
          </div>

          {!isNew && (
            <div className="sidebar-section mt-4">
              <label className="sidebar-label">测试输入 (JSON)</label>
              <textarea className="sidebar-textarea" rows={8}
                value={testInput}
                onChange={e => setTestInput(e.target.value)}
                spellCheck={false} />
              <p className="text-xs text-gray-600 mt-1.5">Ctrl+Enter 运行测试</p>
            </div>
          )}
        </div>

        {/* Right main area */}
        <div className="crawler-editor-main">
          {/* Code editor */}
          <div className="crawler-code-area" style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
            <div className="crawler-code-header">
              <span className="text-xs text-gray-500 font-mono">{form.language === 'python' ? 'script.py' : 'script.js'}</span>
              <span className="text-xs text-gray-600">{lineCount} 行</span>
            </div>
            <div style={{ flex: 1, overflow: 'auto' }}>
              <CodeMirror
                value={form.script}
                height="100%"
                theme={oneDark}
                extensions={cmExtensions}
                onChange={(val) => update('script', val)}
                basicSetup={{
                  lineNumbers: true,
                  foldGutter: true,
                  bracketMatching: true,
                  closeBrackets: true,
                  indentOnInput: true,
                  tabSize: 2,
                }}
                placeholder="// 在此编写爬虫代码..."
              />
            </div>
          </div>

          {/* Test output panel */}
          {!isNew && (
            <div className="crawler-test-output">
              <div className="crawler-code-header">
                <span className="text-xs text-gray-500">运行输出</span>
                <div className="flex items-center gap-3">
                  <span className={`text-xs font-medium ${status.color}`}>
                    {status.icon} {status.label}
                  </span>
                  {testDuration > 0 && (
                    <span className="text-xs text-gray-600">{testDuration}ms</span>
                  )}
                </div>
              </div>
              <div className="crawler-output-content">
                {testStatus === 'idle' && (
                  <div className="text-gray-600 text-sm p-4">点击「运行测试」或按 Ctrl+Enter 执行脚本</div>
                )}
                {testStatus === 'running' && (
                  <div className="text-yellow-400 text-sm p-4 flex items-center gap-2">
                    <span className="spinner w-4 h-4 border-2" />
                    正在执行脚本...
                  </div>
                )}
                {(testStatus === 'success' || testStatus === 'failed') && (
                  <div className="p-4 space-y-2">
                    {testOutput && (
                      <div>
                        <div className="text-xs text-gray-500 mb-1 font-medium">STDOUT</div>
                        <pre className="text-green-400 text-sm whitespace-pre-wrap font-mono bg-black/20 rounded p-3 max-h-60 overflow-auto">{testOutput}</pre>
                      </div>
                    )}
                    {testStderr && (
                      <div>
                        <div className="text-xs text-gray-500 mb-1 font-medium">STDERR</div>
                        <pre className="text-yellow-400 text-sm whitespace-pre-wrap font-mono bg-black/20 rounded p-3 max-h-40 overflow-auto">{testStderr}</pre>
                      </div>
                    )}
                    {testError && (
                      <div>
                        <div className="text-xs text-gray-500 mb-1 font-medium">ERROR</div>
                        <pre className="text-red-400 text-sm whitespace-pre-wrap font-mono bg-red-500/10 rounded p-3">{testError}</pre>
                      </div>
                    )}
                    {!testOutput && !testStderr && !testError && (
                      <div className="text-gray-600 text-sm">脚本无输出</div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
