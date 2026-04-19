// client/src/pages/Home.tsx — Main ModelViz IDE layout
import { useReducer } from "react";
import { AppStateContext, appReducer, defaultAppState } from "@/lib/store";
import { Header } from "@/components/Header";
import { FileTree } from "@/components/FileTree";
import { EditorPanel } from "@/components/EditorPanel";
import { StagingPanel } from "@/components/StagingPanel";
import {
  ResizablePanelGroup,
  ResizablePanel,
  ResizableHandle,
} from "@/components/ui/resizable";

export default function Home() {
  const [state, dispatch] = useReducer(appReducer, defaultAppState);

  return (
    <AppStateContext.Provider value={{ state, dispatch }}>
      <div className="h-screen flex flex-col bg-background text-foreground overflow-hidden">
        <Header />
        <div className="flex-1 overflow-hidden">
          <ResizablePanelGroup direction="horizontal">
            {/* Left: File Tree */}
            <ResizablePanel defaultSize={25} minSize={15} maxSize={40} className="overflow-hidden">
              <FileTree />
            </ResizablePanel>
            <ResizableHandle withHandle />
            {/* Center + Bottom: Editor and Staging */}
            <ResizablePanel defaultSize={75}>
              <ResizablePanelGroup direction="vertical">
                <ResizablePanel defaultSize={70} minSize={30}>
                  <EditorPanel />
                </ResizablePanel>
                <ResizableHandle withHandle />
                <ResizablePanel defaultSize={30} minSize={15}>
                  <StagingPanel />
                </ResizablePanel>
              </ResizablePanelGroup>
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>
      </div>
    </AppStateContext.Provider>
  );
}
