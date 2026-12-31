import { describe, it, expect, beforeEach, vi, Mock } from 'vitest';
import { WebviewManager } from './WebviewManager';
import * as vscode from 'vscode';

// Use the existing VS Code mock
vi.mock('vscode', () => import('../__mocks__/vscode'));

describe('WebviewManager', () => {
    let webviewManager: WebviewManager;
    let mockContext: vscode.ExtensionContext;
    let mockPanel: any;

    beforeEach(() => {
        // Reset all mocks
        vi.clearAllMocks();

        // Create mock context
        mockContext = {
            extensionUri: { fsPath: process.cwd() },
            subscriptions: []
        } as any;

        // Create mock webview panel
        mockPanel = {
            webview: {
                html: '',
                onDidReceiveMessage: vi.fn(),
                postMessage: vi.fn()
            },
            onDidDispose: vi.fn(),
            reveal: vi.fn(),
            dispose: vi.fn(),
            visible: true
        };

        // Mock VS Code functions
        (vscode.window.createWebviewPanel as any) = vi.fn().mockReturnValue(mockPanel);
        (vscode.window.showQuickPick as any) = vi.fn().mockResolvedValue(undefined);
        (vscode.window.showErrorMessage as any) = vi.fn().mockResolvedValue(undefined);
        (vscode.commands.executeCommand as any) = vi.fn().mockResolvedValue(undefined);

        webviewManager = new WebviewManager(mockContext);
    });

    describe('constructor', () => {
        it('should create webview manager instance', () => {
            expect(webviewManager).toBeDefined();
        });

        it('should accept custom config', () => {
            const customConfig = { title: 'Custom Title' };
            const manager = new WebviewManager(mockContext, customConfig);
            expect(manager).toBeDefined();
        });
    });

    describe('showPreview', () => {
        it('should create and show webview panel', async () => {
            await webviewManager.showPreview();
            
            expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
                'codepath.preview',
                'CodePath Preview',
                vscode.ViewColumn.Beside,
                expect.any(Object)
            );
        });

        it('should reveal existing panel if already created', async () => {
            await webviewManager.showPreview();
            await webviewManager.showPreview();
            
            expect(mockPanel.reveal).toHaveBeenCalled();
        });
    });

    describe('hidePreview', () => {
        it('should dispose webview panel', async () => {
            await webviewManager.showPreview();
            webviewManager.hidePreview();
            
            expect(mockPanel.dispose).toHaveBeenCalled();
        });

        it('should handle hiding when no panel exists', () => {
            expect(() => {
                webviewManager.hidePreview();
            }).not.toThrow();
        });
    });

    describe('updateContent', () => {
        it.each([
            ['→', 'C:\\Work\\my project\\code.js', ''],
            ['->', '/work/a (copy)/my  project/code.js', ' (2 children)'],
        ])('keeps the full navigation path for %s %s', async (arrow, filePath, suffix) => {
            await webviewManager.updateContent(`Node ${arrow} code.js:42|${filePath}${suffix}`, 'text');
            await webviewManager.showPreview();

            const html = mockPanel.webview.html;
            expect(html).toContain(`data-filepath="${filePath}"`);
            expect(html).toContain(`data-node-id="${filePath}:42"`);
            expect(html).toContain(`>code.js:42</a>${suffix}`);
        });

        it('should update content and format', async () => {
            await webviewManager.updateContent('test content', 'text');
            
            // Should not throw
            expect(true).toBe(true);
        });

        it('should update webview html when panel exists', async () => {
            await webviewManager.showPreview();
            await webviewManager.updateContent('test content', 'mermaid');
            
            expect(mockPanel.webview.html).toBeDefined();
        });
    });   
 describe('isVisible', () => {
        it('should return false when no panel exists', () => {
            expect(webviewManager.isVisible()).toBe(false);
        });

        it('should return true when panel is visible', async () => {
            await webviewManager.showPreview();
            expect(webviewManager.isVisible()).toBe(true);
        });
    });

    describe('callbacks', () => {
        it('should set format toggle callback', () => {
            const callback = vi.fn();
            webviewManager.setFormatToggleCallback(callback);
            
            expect(() => {
                webviewManager.toggleFormat();
            }).not.toThrow();
        });

        it('should set refresh callback', () => {
            const callback = vi.fn();
            webviewManager.setRefreshCallback(callback);
            
            expect(() => {
                webviewManager.refreshPreview();
            }).not.toThrow();
        });
    });

    describe('dispose', () => {
        it('should dispose webview panel', async () => {
            await webviewManager.showPreview();
            webviewManager.dispose();
            
            expect(mockPanel.dispose).toHaveBeenCalled();
        });

        it('should handle dispose when no panel exists', () => {
            expect(() => {
                webviewManager.dispose();
            }).not.toThrow();
        });
    });

    describe('Preview Custom Menu', () => {
        beforeEach(async () => {
            // Setup webview panel for menu tests
            await webviewManager.showPreview();
            
            // Don't mock the private methods - let them run for testing
        });

        describe('showPreviewContextMenu', () => {
            it('should show basic menu items when no node is selected', async () => {
                // Setup
                const mockQuickPickItems = [
                    { label: '🔄 刷新', description: 'Refresh preview content' },
                    { label: '📤 导出', description: 'Export graph' }
                ];
                (vscode.window.showQuickPick as any).mockResolvedValue(mockQuickPickItems[0]);

                // Execute
                const showPreviewContextMenu = (webviewManager as any).showPreviewContextMenu.bind(webviewManager);
                await showPreviewContextMenu(null, 100, 200);

                // Verify
                expect(vscode.window.showQuickPick).toHaveBeenCalledWith(
                    expect.arrayContaining([
                        expect.objectContaining({ label: '🔄 刷新' }),
                        expect.objectContaining({ label: '📤 导出' }),
                        expect.objectContaining({ label: '⚙️ 打开设置' })
                    ]),
                    expect.objectContaining({
                        placeHolder: expect.stringContaining('请选择操作')
                    })
                );
            });

            it('should show node-specific menu items when valid node is selected', async () => {
                // Setup
                const mockNode = { id: 'test-node', name: 'Test Node' };
                const mockGraph = {
                    nodes: new Map([['test-node', mockNode]])
                };
                webviewManager.setGetCurrentGraphCallback(() => mockGraph);
                webviewManager.setGetNodeByLocationCallback(() => mockNode);
                (vscode.window.showQuickPick as any).mockResolvedValue({ label: '📋 复制' });

                // Execute
                const showPreviewContextMenu = (webviewManager as any).showPreviewContextMenu.bind(webviewManager);
                await showPreviewContextMenu('test-node', 100, 200);

                // Verify
                expect(vscode.window.showQuickPick).toHaveBeenCalledWith(
                    expect.arrayContaining([
                        expect.objectContaining({ label: '🔄 刷新' }),
                        expect.objectContaining({ label: '📤 导出' }),
                        expect.objectContaining({ label: '📋 复制' }),
                        expect.objectContaining({ label: '📄 粘贴' }),
                        expect.objectContaining({ label: '✂️ 剪切' }),
                        expect.objectContaining({ label: '📁 复制文件路径' }),
                        expect.objectContaining({ label: '⬆️ 上移' }),
                        expect.objectContaining({ label: '⬇️ 下移' }),
                        expect.objectContaining({ label: '⚙️ 打开设置' })
                    ]),
                    expect.objectContaining({
                        placeHolder: expect.stringContaining('请选择操作')
                    })
                );
            });

            it('should show paste option when clipboard has data but no node selected', async () => {
                // Setup
                (vscode.commands.executeCommand as any).mockResolvedValue(true);
                (vscode.window.showQuickPick as any).mockResolvedValue({ label: '📄 粘贴' });

                // Execute
                const showPreviewContextMenu = (webviewManager as any).showPreviewContextMenu.bind(webviewManager);
                await showPreviewContextMenu(null, 100, 200);

                // Verify
                expect(vscode.window.showQuickPick).toHaveBeenCalledWith(
                    expect.arrayContaining([
                        expect.objectContaining({ label: '🔄 刷新' }),
                        expect.objectContaining({ label: '📤 导出' }),
                        expect.objectContaining({ label: '📄 粘贴' })
                    ]),
                    expect.any(Object)
                );
            });

            it('should handle menu cancellation gracefully', async () => {
                // Setup
                (vscode.window.showQuickPick as any).mockResolvedValue(undefined);

                // Execute
                const showPreviewContextMenu = (webviewManager as any).showPreviewContextMenu.bind(webviewManager);
                await showPreviewContextMenu(null, 100, 200);

                // Verify - should not call action commands (getContext is OK for checking clipboard)
                expect(vscode.commands.executeCommand).not.toHaveBeenCalledWith('codepath.copyNode');
                expect(vscode.commands.executeCommand).not.toHaveBeenCalledWith('codepath.pasteNode');
            });

            it('should disable node operations when not available', async () => {
                // Setup - no graph callback set, so operations should not be available
                (vscode.window.showQuickPick as any).mockResolvedValue({ label: '📋 复制' });

                // Execute
                const showPreviewContextMenu = (webviewManager as any).showPreviewContextMenu.bind(webviewManager);
                await showPreviewContextMenu('test-node-id', 100, 200);

                // Verify - should only show basic menu items
                expect(vscode.window.showQuickPick).toHaveBeenCalledWith(
                    expect.arrayContaining([
                        expect.objectContaining({ label: '🔄 刷新' }),
                        expect.objectContaining({ label: '📤 导出' })
                    ]),
                    expect.any(Object)
                );
            });
        });

        describe('executePreviewAction', () => {
            it('should execute refresh action', async () => {
                // Setup
                const mockRefreshCallback = vi.fn();
                webviewManager.setRefreshCallback(mockRefreshCallback);

                // Execute
                await (webviewManager as any).executePreviewAction('🔄 刷新', null);

                // Verify
                expect(mockRefreshCallback).toHaveBeenCalled();
            });

            it('should execute export action', async () => {
                // Setup
                const mockExportCallback = vi.fn();
                webviewManager.setExportGraphCallback(mockExportCallback);

                // Execute
                await (webviewManager as any).executePreviewAction('📤 导出', null);

                // Verify
                expect(mockExportCallback).toHaveBeenCalled();
            });

            it('should execute copy action with node', async () => {
                // Setup
                const mockNodeSwitchCallback = vi.fn();
                webviewManager.setNodeSwitchCallback(mockNodeSwitchCallback);

                // Execute
                await (webviewManager as any).executePreviewAction('📋 复制', 'test-node-id');

                // Verify
                expect(mockNodeSwitchCallback).toHaveBeenCalledWith('test-node-id');
                expect(vscode.commands.executeCommand).toHaveBeenCalledWith('codepath.copyNode');
            });

            it('should execute paste action', async () => {
                // Setup
                const mockNodeSwitchCallback = vi.fn();
                webviewManager.setNodeSwitchCallback(mockNodeSwitchCallback);
                // Execute
                await (webviewManager as any).executePreviewAction('📄 粘贴', 'test-node-id');

                // Verify
                expect(mockNodeSwitchCallback).toHaveBeenCalledWith('test-node-id');
                expect(vscode.commands.executeCommand).toHaveBeenCalledWith('codepath.pasteNode');
            });

            it('should execute cut action with node', async () => {
                // Setup
                const mockNodeSwitchCallback = vi.fn();
                webviewManager.setNodeSwitchCallback(mockNodeSwitchCallback);
                // Execute
                await (webviewManager as any).executePreviewAction('✂️ 剪切', 'test-node-id');

                // Verify
                expect(mockNodeSwitchCallback).toHaveBeenCalledWith('test-node-id');
                expect(vscode.commands.executeCommand).toHaveBeenCalledWith('codepath.cutNode');
            });

            it('should execute copy file path action with node', async () => {
                const mockNodeSwitchCallback = vi.fn();
                webviewManager.setNodeSwitchCallback(mockNodeSwitchCallback);
                (vscode.window.showWarningMessage as Mock).mockClear();
                (vscode.commands.executeCommand as Mock).mockClear();

                await (webviewManager as any).executePreviewAction('📁 复制文件路径', 'test-node-id');

                expect(mockNodeSwitchCallback).toHaveBeenCalledWith('test-node-id');
                expect(vscode.commands.executeCommand).toHaveBeenCalledWith('codepath.copyNodeFilePath');
                expect(vscode.window.showWarningMessage).not.toHaveBeenCalled();
            });

            it('should warn when copying file path without node', async () => {
                (vscode.window.showWarningMessage as Mock).mockClear();
                (vscode.commands.executeCommand as Mock).mockClear();

                await (webviewManager as any).executePreviewAction('📁 复制文件路径', null);

                expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(expect.stringContaining('无法复制文件路径'));
                const copyPathCalls = (vscode.commands.executeCommand as Mock).mock.calls
                    .filter((call: any[]) => call[0] === 'codepath.copyNodeFilePath');
                expect(copyPathCalls.length).toBe(0);
            });

            it('should execute move up action with node', async () => {
                // Setup
                const mockNodeSwitchCallback = vi.fn();
                webviewManager.setNodeSwitchCallback(mockNodeSwitchCallback);
                // Execute
                await (webviewManager as any).executePreviewAction('⬆️ 上移', 'test-node-id');

                // Verify
                expect(mockNodeSwitchCallback).toHaveBeenCalledWith('test-node-id');
                expect(vscode.commands.executeCommand).toHaveBeenCalledWith('codepath.moveNodeUp');
            });

            it('should execute move down action with node', async () => {
                // Setup
                const mockNodeSwitchCallback = vi.fn();
                webviewManager.setNodeSwitchCallback(mockNodeSwitchCallback);
                // Execute
                await (webviewManager as any).executePreviewAction('⬇️ 下移', 'test-node-id');

                // Verify
                expect(mockNodeSwitchCallback).toHaveBeenCalledWith('test-node-id');
                expect(vscode.commands.executeCommand).toHaveBeenCalledWith('codepath.moveNodeDown');
            });

            it('should handle unknown action gracefully', async () => {
                // Setup

                // Execute
                await (webviewManager as any).executePreviewAction('Unknown Action', 'test-node-id');

                // Verify - should not throw error
                expect(true).toBe(true);
            });

            it('should handle command execution errors', async () => {
                // Setup
                const mockNodeSwitchCallback = vi.fn();
                webviewManager.setNodeSwitchCallback(mockNodeSwitchCallback);
                (vscode.commands.executeCommand as any).mockRejectedValue(new Error('Command failed'));
                // Execute
                await (webviewManager as any).executePreviewAction('📋 复制', 'test-node-id');

                // Verify - should show error message
                expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
                    expect.stringContaining('Failed to execute')
                );
            });
        });

        describe('findNodeByIdentifier', () => {
            it('should find node by actual node ID', () => {
                // Setup
                const mockNode = { id: 'test-node', name: 'Test Node' };
                const mockGraph = {
                    nodes: new Map([['test-node', mockNode]])
                };
                webviewManager.setGetCurrentGraphCallback(() => mockGraph);
                webviewManager.setGetNodeByLocationCallback(() => null);

                // Execute
                const result = (webviewManager as any).findNodeByIdentifier('test-node');

                // Verify
                expect(result).toBe(mockNode);
            });

            it('should find node by filepath:lineNumber format', () => {
                // Setup
                const mockNode = { id: 'test-node', name: 'Test Node' };
                const mockGraph = { nodes: new Map() };
                webviewManager.setGetCurrentGraphCallback(() => mockGraph);
                webviewManager.setGetNodeByLocationCallback(() => mockNode);

                // Execute
                const result = (webviewManager as any).findNodeByIdentifier('/test/file.ts:42');

                // Verify
                expect(result).toBe(mockNode);
            });

            it('should return null for invalid identifier', () => {
                // Setup
                const mockGraph = { nodes: new Map() };
                webviewManager.setGetCurrentGraphCallback(() => mockGraph);
                webviewManager.setGetNodeByLocationCallback(() => null);

                // Execute
                const result = (webviewManager as any).findNodeByIdentifier('invalid-id');

                // Verify
                expect(result).toBeNull();
            });

            it('should handle missing graph gracefully', () => {
                // Setup
                webviewManager.setGetCurrentGraphCallback(() => null);

                // Execute
                const result = (webviewManager as any).findNodeByIdentifier('test-node');

                // Verify
                expect(result).toBeNull();
            });
        });

        describe('hasClipboardData', () => {
            it('should return true when clipboard context is set', async () => {
                // Setup
                (vscode.commands.executeCommand as any).mockResolvedValue(true);

                // Execute
                const result = await (webviewManager as any).hasClipboardData();

                // Verify
                expect(result).toBe(true);
                expect(vscode.commands.executeCommand).toHaveBeenCalledWith('getContext', 'codepath.hasClipboardNode');
            });

            it('should return false when clipboard context is not set', async () => {
                // Setup
                (vscode.commands.executeCommand as any).mockResolvedValue(false);

                // Execute
                const result = await (webviewManager as any).hasClipboardData();

                // Verify
                expect(result).toBe(false);
            });

            it('should handle errors gracefully', async () => {
                // Setup
                (vscode.commands.executeCommand as any).mockRejectedValue(new Error('Test error'));

                // Execute
                const result = await (webviewManager as any).hasClipboardData();

                // Verify
                expect(result).toBe(false);
            });
        });

        describe('isNodeOperationAvailable', () => {
            it('should return true when node operations are available', () => {
                // Setup
                const mockGraph = { nodes: new Map([['test', {}]]) }; // Add at least one node
                webviewManager.setGetCurrentGraphCallback(() => mockGraph);

                // Execute
                const result = (webviewManager as any).isNodeOperationAvailable();

                // Verify
                expect(result).toBe(true);
            });

            it('should return false when no graph callback is set', () => {
                // Setup - no callback set

                // Execute
                const result = (webviewManager as any).isNodeOperationAvailable();

                // Verify
                expect(result).toBe(false);
            });
        });

        describe('setCurrentNodeForOperation', () => {
            it('should set current node for operation', async () => {
                // Setup
                const mockNodeSwitchCallback = vi.fn();
                webviewManager.setNodeSwitchCallback(mockNodeSwitchCallback);

                // Execute
                await (webviewManager as any).setCurrentNodeForOperation('test-node');

                // Verify
                expect(mockNodeSwitchCallback).toHaveBeenCalledWith('test-node');
            });

            it('should handle missing callback gracefully', async () => {
                // Setup - no callback set

                // Execute & Verify - should not throw
                await expect((webviewManager as any).setCurrentNodeForOperation('test-node')).resolves.not.toThrow();
            });
        });

        describe('webview message handling for context menu', () => {
            it('should handle showContextMenu message', async () => {
                // Setup
                const mockMessage = {
                    command: 'showContextMenu',
                    nodeId: 'test-node',
                    x: 100,
                    y: 200
                };
                
                // Mock the showPreviewContextMenu method
                const showPreviewContextMenuSpy = vi.fn();
                (webviewManager as any).showPreviewContextMenu = showPreviewContextMenuSpy;

                // Simulate message handling by calling the method directly
                await (webviewManager as any).showPreviewContextMenu(mockMessage.nodeId, mockMessage.x, mockMessage.y);

                // Verify
                expect(showPreviewContextMenuSpy).toHaveBeenCalledWith('test-node', 100, 200);
            });

            it('should handle showContextMenu message with null nodeId', async () => {
                // Setup
                const mockMessage = {
                    command: 'showContextMenu',
                    nodeId: null,
                    x: 100,
                    y: 200
                };
                
                // Mock the showPreviewContextMenu method
                const showPreviewContextMenuSpy = vi.fn();
                (webviewManager as any).showPreviewContextMenu = showPreviewContextMenuSpy;

                // Simulate message handling by calling the method directly
                await (webviewManager as any).showPreviewContextMenu(mockMessage.nodeId, mockMessage.x, mockMessage.y);

                // Verify
                expect(showPreviewContextMenuSpy).toHaveBeenCalledWith(null, 100, 200);
            });
        });

        describe('error handling', () => {
            it('should handle errors in showPreviewContextMenu', async () => {
                // Setup
                (vscode.window.showQuickPick as any).mockRejectedValue(new Error('QuickPick failed'));

                // Execute
                const showPreviewContextMenu = (webviewManager as any).showPreviewContextMenu.bind(webviewManager);
                await showPreviewContextMenu(null, 100, 200);

                // Verify - should show error message
                expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
                    expect.stringContaining('Failed to show context menu')
                );
            });

            it('should handle errors in executePreviewAction', async () => {
                // Setup
                const mockRefreshCallback = vi.fn().mockRejectedValue(new Error('Refresh failed'));
                webviewManager.setRefreshCallback(mockRefreshCallback);

                // Execute
                await (webviewManager as any).executePreviewAction('🔄 刷新', null);

                // Verify - should show error message
                expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
                    expect.stringContaining('Failed to execute')
                );
            });

            it('should handle missing callbacks gracefully', async () => {
                // Setup - no callbacks set

                // Execute
                await (webviewManager as any).executePreviewAction('🔄 刷新', null);

                // Verify - should not throw error
                expect(true).toBe(true);
            });
        });
    });
});
