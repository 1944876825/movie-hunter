import { HashRouter, Routes, Route } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Search from './pages/Search';
import SaveLink from './pages/SaveLink';
import Tasks from './pages/Tasks';
import Cloud from './pages/Cloud';
import Sources from './pages/Sources';
import DepsManager from './pages/DepsManager';
import Settings from './pages/Settings';
import CrawlerEditorPage from './pages/CrawlerEditorPage';

export default function App() {
  return (
    <HashRouter>
      <ToastProvider>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/search" element={<Search />} />
            <Route path="/save" element={<SaveLink />} />
            <Route path="/tasks" element={<Tasks />} />
            <Route path="/cloud" element={<Cloud />} />
            <Route path="/sources" element={<Sources />} />
            <Route path="/sources/crawlers/new" element={<CrawlerEditorPage />} />
            <Route path="/sources/crawlers/:id" element={<CrawlerEditorPage />} />
            <Route path="/deps" element={<DepsManager />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
        </Routes>
      </ToastProvider>
    </HashRouter>
  );
}
