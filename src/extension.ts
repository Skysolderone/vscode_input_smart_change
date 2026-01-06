// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';
import { exec } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';

// 创建输出通道用于显示日志
let outputChannel: vscode.OutputChannel;

// 日志输出函数（同时输出到控制台和输出通道）
function log(message: string, ...args: any[]) {
	const timestamp = new Date().toLocaleTimeString();
	const argsStr = args.length > 0 ? ' ' + JSON.stringify(args) : '';
	const logMessage = `[${timestamp}] ${message}${argsStr}`;
	
	// 始终输出到控制台
	console.log(logMessage);
	
	// 输出到输出通道
	if (outputChannel) {
		outputChannel.appendLine(logMessage);
	} else {
		// 如果输出通道未初始化，尝试创建
		console.warn('输出通道未初始化，尝试创建...');
		try {
			outputChannel = vscode.window.createOutputChannel('ws-change-input');
			outputChannel.appendLine(logMessage);
		} catch (e) {
			console.error('无法创建输出通道:', e);
		}
	}
}

function logError(message: string, ...args: any[]) {
	const timestamp = new Date().toLocaleTimeString();
	const argsStr = args.length > 0 ? ' ' + JSON.stringify(args) : '';
	const logMessage = `[${timestamp}] [ERROR] ${message}${argsStr}`;
	
	// 始终输出到控制台
	console.error(logMessage);
	
	// 输出到输出通道
	if (outputChannel) {
		outputChannel.appendLine(logMessage);
		outputChannel.show(true); // 错误时自动显示
	} else {
		// 如果输出通道未初始化，尝试创建
		console.warn('输出通道未初始化，尝试创建...');
		try {
			outputChannel = vscode.window.createOutputChannel('ws-change-input');
			outputChannel.appendLine(logMessage);
			outputChannel.show(true);
		} catch (e) {
			console.error('无法创建输出通道:', e);
		}
	}
}

// This method is called when your extension is activated
// Your extension is activated the very first time the command is executed
export function activate(context: vscode.ExtensionContext) {

	// 创建输出通道
	outputChannel = vscode.window.createOutputChannel('ws-change-input');
	outputChannel.show(true); // 自动显示输出通道
	
	// 检查是否在远程环境中运行
	const isRemote = vscode.env.remoteName !== undefined;

	// The command has been defined in the package.json file
	// Now provide the implementation of the command with registerCommand
	// The commandId parameter must match the command field in package.json
	const disposable = vscode.commands.registerCommand('ws-change-input.helloWorld', () => {
		// The code you place here will be executed every time your command is executed
		// Display a message box to the user
		vscode.window.showInformationMessage('Hello World from ws_change_input!');
	});

	// 获取当前光标位置的命令
	const getCursorPositionDisposable = vscode.commands.registerCommand('ws-change-input.getCursorPosition', () => {
		const editor = vscode.window.activeTextEditor;
		if (!editor) {
			vscode.window.showWarningMessage('没有活动的编辑器');
			return;
		}

		const position = editor.selection.active;
		const line = position.line + 1; // VS Code 的行号从 0 开始，显示时加 1
		const character = position.character + 1; // 列号也从 0 开始，显示时加 1

		const message = `光标位置: 第 ${line} 行，第 ${character} 列 (行: ${position.line}, 列: ${position.character})`;
		vscode.window.showInformationMessage(message);
	});

	// 获取当前输入法状态的命令
	const getInputMethodStatusDisposable = vscode.commands.registerCommand('ws-change-input.getInputMethodStatus', () => {
		getCurrentInputMethod((status) => {
			const statusText = status === 'chinese' ? '中文' : status === 'english' ? '英文' : '未知';
			vscode.window.showInformationMessage(`当前输入法状态: ${statusText}`);
		});
	});

	// 显示日志输出通道的命令
	const showLogDisposable = vscode.commands.registerCommand('ws-change-input.showLog', () => {
		if (outputChannel) {
			outputChannel.show(true);
			vscode.window.showInformationMessage('日志输出通道已打开');
		} else {
			vscode.window.showWarningMessage('输出通道未初始化');
		}
	});

	// 存储输入法 key 的变量（用于缓存）
	let chineseIMKey: string | null = null;
	let englishIMKey: string | null = null;

	// 获取并缓存输入法 key
	function getInputMethodKeys(callback: () => void) {
		const imSelectPath = getImSelectPath();
		
		// 先获取当前输入法 key
			exec(`"${imSelectPath}"`, (error, stdout) => {
				if (error) {
					callback();
					return;
				}

			const currentKey = stdout ? stdout.trim() : '';

			// 判断当前是中文还是英文
			const isChinese = /0804|0404|1004|2052|4100/.test(currentKey);
			
			if (isChinese) {
				chineseIMKey = currentKey;
				englishIMKey = '1033'; // 英文输入法
			} else {
				englishIMKey = currentKey;
				chineseIMKey = '2052'; // 中文输入法
			}

			callback();
		});
	}

	// 使用 Alt+Shift 切换输入法（备用方法）
	function switchInputMethodByAltShift() {
		const powershellScript = `Add-Type @"
using System;
using System.Runtime.InteropServices;
public class InputMethod {
	[DllImport("user32.dll")]
	public static extern IntPtr GetForegroundWindow();
	[DllImport("user32.dll")]
	public static extern bool PostMessage(IntPtr hWnd, uint Msg, IntPtr wParam, IntPtr lParam);
}
"@
$hwnd = [InputMethod]::GetForegroundWindow()
$VK_MENU = 0x12
$VK_SHIFT = 0x10
$WM_KEYDOWN = 0x0100
$WM_KEYUP = 0x0101
[InputMethod]::PostMessage($hwnd, $WM_KEYDOWN, [IntPtr]$VK_MENU, [IntPtr]::Zero) | Out-Null
[InputMethod]::PostMessage($hwnd, $WM_KEYDOWN, [IntPtr]$VK_SHIFT, [IntPtr]::Zero) | Out-Null
Start-Sleep -Milliseconds 50
[InputMethod]::PostMessage($hwnd, $WM_KEYUP, [IntPtr]$VK_SHIFT, [IntPtr]::Zero) | Out-Null
[InputMethod]::PostMessage($hwnd, $WM_KEYUP, [IntPtr]$VK_MENU, [IntPtr]::Zero) | Out-Null
Write-Output "Switched"`;

		const tempScriptPath = path.join(os.tmpdir(), `switch-input-alt-shift-${Date.now()}.ps1`);
		try {
			fs.writeFileSync(tempScriptPath, powershellScript, 'utf8');
			exec(`powershell -NoProfile -ExecutionPolicy Bypass -File "${tempScriptPath}"`, (error) => {
				try {
					fs.unlinkSync(tempScriptPath);
				} catch (e) {
					// 忽略删除错误
				}
				if (error) {
					logError('使用 Alt+Shift 切换输入法失败:', error.message);
				}
			});
		} catch (err) {
			logError('创建临时脚本文件失败:', err);
		}
	}

	// 使用 im-select.exe 切换输入法
	function switchInputMethodByImSelect(targetLanguage: 'chinese' | 'english') {
		// 只在 Windows 系统或 WSL 上执行
		if (os.platform() !== 'win32' && !isWSL()) {
			return;
		}

		const imSelectPath = getImSelectPath();

		// 先获取当前输入法状态
		getCurrentInputMethod((currentStatus) => {
			// 判断是否需要切换
			const needSwitch = (targetLanguage === 'chinese' && currentStatus !== 'chinese') ||
			                   (targetLanguage === 'english' && currentStatus !== 'english');

			if (!needSwitch) {
				return;
			}

			// 先尝试获取当前输入法 key，然后判断目标输入法的 key
			execWindowsCommand(`"${imSelectPath}"`, (error, stdout) => {
				if (error) {
					switchInputMethodByAltShift();
					return;
				}

				const currentKey = stdout ? stdout.trim() : '';
				const isChinese = /0804|0404|1004|2052|4100/.test(currentKey);
				
				// 确定目标输入法的 key
				let targetKey: string | null = null;
				if (targetLanguage === 'chinese') {
					// 如果当前是英文，尝试使用常见的中文输入法 key
					if (!isChinese) {
						// 尝试常见的中文输入法 key，优先使用 2052（如果用户系统中有）
						targetKey = '2052'; // 先尝试 2052
					}
				} else {
					// 如果当前是中文，需要切换到英文
					if (isChinese) {
						// 使用 1033 作为英文输入法的 key
						targetKey = '1033'; // 英文输入法
					}
				}

				if (targetKey) {
					// 使用 im-select.exe 切换输入法
					execWindowsCommand(`"${imSelectPath}" ${targetKey}`, (error2, stdout2, stderr2) => {
						if (error2) {
							// 如果 im-select 失败，使用 Alt+Shift 作为备用方法
							switchInputMethodByAltShift();
						}
					});
				} else {
					// 如果无法确定目标 key，使用 Alt+Shift 切换
					switchInputMethodByAltShift();
				}
			});
		});
	}

	// 检测是否在 WSL 环境
	function isWSL(): boolean {
		if (os.platform() !== 'linux') {
			return false;
		}
		// 检查是否在 WSL 中（通过检查 /proc/version 或环境变量）
		try {
			const release = os.release();
			const isWslEnv = release.toLowerCase().includes('microsoft') || 
			                 release.toLowerCase().includes('wsl') ||
			                 process.env.WSL_DISTRO_NAME !== undefined;
			return isWslEnv;
		} catch (e) {
			return false;
		}
	}

	// 获取 im-select.exe 的路径
	function getImSelectPath(): string {
		// 获取扩展的根目录
		// 在开发时：__dirname 是 dist/，所以需要 ../
		// 在打包后：__dirname 是扩展根目录，所以直接使用
		let extRoot: string;
		
		// 检查是否在 dist 目录中（开发模式）
		if (__dirname.endsWith('dist') || __dirname.endsWith('out')) {
			extRoot = path.join(__dirname, '..');
		} else {
			// 打包后的情况
			extRoot = __dirname;
		}
		
		let exePath = path.join(extRoot, 'im-select', 'im-select.exe');
		
		// 检查文件是否存在
		try {
			if (!fs.existsSync(exePath)) {
				// 尝试其他可能的路径
				const altPaths = [
					path.join(extRoot, 'im-select', 'im-select.exe'),
					path.join(__dirname, 'im-select', 'im-select.exe'),
					path.join(__dirname, '..', 'im-select', 'im-select.exe'),
					path.join(__dirname, '..', '..', 'im-select', 'im-select.exe'),
				];
				
				for (const altPath of altPaths) {
					if (fs.existsSync(altPath)) {
						exePath = altPath;
						break;
					}
				}
			}
		} catch (e) {
			logError(`获取 im-select 路径失败: ${e}`);
		}
		
		// 如果在 WSL 中，确保返回 Linux 路径格式
		if (isWSL()) {
			// 在 WSL 中，需要确保路径是 Linux 格式（/mnt/d/...）
			// 如果路径是 Windows 格式（D:\...），转换为 Linux 格式
			if (exePath.match(/^[A-Z]:\\/i)) {
				// 转换 D:\... 为 /mnt/d/...
				const drive = exePath[0].toLowerCase();
				exePath = exePath.replace(/^[A-Z]:\\/i, `/mnt/${drive}/`).replace(/\\/g, '/');
			} else if (exePath.includes('\\')) {
				// 如果包含反斜杠但不是 Windows 格式，转换为正斜杠
				exePath = exePath.replace(/\\/g, '/');
			}
			// 如果已经是 Linux 格式（/mnt/...），直接返回
			if (exePath.startsWith('/mnt/')) {
				return exePath;
			}
			// 如果路径不是绝对路径，尝试构建绝对路径
			if (!exePath.startsWith('/')) {
				const extDir = __dirname.replace(/\\/g, '/');
				if (extDir.startsWith('/mnt/')) {
					exePath = path.join(extDir, '..', 'im-select', 'im-select.exe').replace(/\\/g, '/');
				}
			}
		}
		
		return exePath;
	}

	// 在 WSL 中执行 Windows 命令
	function execWindowsCommand(command: string, callback: (error: any, stdout: string, stderr: string) => void) {
		if (isWSL()) {
			// 在 WSL 中，需要解析命令并正确执行 Windows 程序
			// 解析命令，分离路径和参数
			const match = command.match(/^"([^"]+)"(?:\s+(.+))?$/);
			let exePath = '';
			let args = '';
			
			if (match) {
				exePath = match[1];
				args = match[2] || '';
			} else {
				// 如果没有引号，尝试按空格分割
				const parts = command.trim().split(/\s+/);
				exePath = parts[0];
				args = parts.slice(1).join(' ');
			}
			
			// 在 WSL 中，getImSelectPath() 已经返回 Linux 路径格式
			// 直接使用这个路径，确保是 Linux 格式（/mnt/d/...）
			let linuxExePath = exePath;
			
			// 如果路径是 Windows 格式（D:\...），转换为 Linux 格式（/mnt/d/...）
			if (exePath.match(/^[A-Z]:\\/i)) {
				// 转换 D:\... 为 /mnt/d/...
				const drive = exePath[0].toLowerCase();
				linuxExePath = exePath.replace(/^[A-Z]:\\/i, `/mnt/${drive}/`).replace(/\\/g, '/');
			} else if (exePath.includes('\\')) {
				// 如果包含反斜杠，转换为正斜杠
				linuxExePath = exePath.replace(/\\/g, '/');
			}
			
			// 确保路径是绝对路径（以 /mnt/ 开头）
			if (!linuxExePath.startsWith('/mnt/') && !linuxExePath.startsWith('/')) {
				// 如果不是绝对路径，尝试构建
				const extDir = __dirname.replace(/\\/g, '/');
				if (extDir.startsWith('/mnt/')) {
					linuxExePath = path.join(extDir, '..', 'im-select', 'im-select.exe').replace(/\\/g, '/');
				}
			}
			
			// 构建命令（在 WSL 中直接执行 .exe，使用 Linux 路径格式）
			const fullCommand = args ? `${linuxExePath} ${args}` : linuxExePath;
			
			// 直接执行 .exe 文件
			exec(fullCommand, (error, stdout, stderr) => {
				if (error) {
					logError(`执行命令失败: ${fullCommand}`, error.message);
				}
				callback(error, stdout, stderr);
			});
		} else {
			exec(command, callback);
		}
	}

	// 获取当前输入法状态（使用 im-select.exe）
	// 参考: https://github.com/daipeihust/im-select
	function getCurrentInputMethod(callback: (status: 'chinese' | 'english' | 'unknown') => void) {
		// 只在 Windows 系统或 WSL 上执行
		if (os.platform() !== 'win32' && !isWSL()) {
			callback('unknown');
			return;
		}

		const imSelectPath = getImSelectPath();
		
		// 使用 im-select.exe 获取当前输入法的 key
		// 根据文档：运行 im-select.exe（不带参数）可以获取当前输入法的 key
		execWindowsCommand(`"${imSelectPath}"`, (error, stdout, stderr) => {
			if (error) {
				logError('获取输入法状态失败:', error.message);
				callback('unknown');
				return;
			}

			const currentIMKey = stdout ? stdout.trim() : '';

			// 根据输入法 key 判断是中文还是英文
			// 中文输入法的 key 通常包含 "0804" (简体中文) 或 "0404" (繁体中文), "2052" 等
			// 英文输入法的 key 通常包含 "0409" (美式英语), "0809" (英式英语), "1033" (英文) 等
			const isChinese = /0804|0404|1004|2052|4100/.test(currentIMKey);
			const isEnglish = /0409|0809|1009|1033|4105/.test(currentIMKey);

			if (isChinese) {
				callback('chinese');
			} else if (isEnglish) {
				callback('english');
			} else {
				// 如果无法判断，尝试通过其他方式
				// 如果 key 中包含非数字字符，可能是中文输入法（如搜狗、微软拼音等）
				if (currentIMKey && !/^\d+$/.test(currentIMKey)) {
					// 可能是中文输入法，但不确定
					callback('unknown');
				} else {
					// 默认认为是英文
					callback('english');
				}
			}
		});
	}

	// 切换输入法为中文
	function switchToChineseInput() {
		switchInputMethodByImSelect('chinese');
	}

	// 切换输入法为英文
	function switchToEnglishInput() {
		switchInputMethodByImSelect('english');
	}

	// 检查光标前一个字符的语言类型
	function checkPreviousCharLanguage(editor: vscode.TextEditor) {
		const position = editor.selection.active;
		const lineText = editor.document.lineAt(position.line).text;
		
		if (position.character > 0) {
			const prevChar = lineText.charAt(position.character - 1);
			
			if (prevChar) {
				// 判断是否是中文字符
				// \u4e00-\u9fff: CJK统一汉字
				// \u3400-\u4dbf: CJK扩展A
				// \uf900-\ufaff: CJK兼容汉字
				const isChinese = /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff]/.test(prevChar);
				
				// 判断是否是英文字符（字母 a-z, A-Z）
				const isEnglish = /[a-zA-Z]/.test(prevChar);
				// 判断是否是数字
				const isDigit = /[0-9]/.test(prevChar);
				
				return { char: prevChar, isChinese, isEnglish, isDigit };
			}
		}
		return null;
	}

	// 监听光标位置变化，检查前一个字符的语言类型并切换输入法
	const selectionChangeDisposable = vscode.window.onDidChangeTextEditorSelection((event) => {
		const result = checkPreviousCharLanguage(event.textEditor);
		if (result) {
			if (result.isChinese) {
				vscode.window.setStatusBarMessage(`前一个字符是中文: "${result.char}" - 正在切换输入法为中文...`, 2000);
				// 切换输入法为中文
				switchToChineseInput();
			} else if (result.isDigit) {
				// 数字不切换输入法，保持当前
				vscode.window.setStatusBarMessage(`前一个字符是数字: "${result.char}" - 保持当前输入法`, 1500);
			} else {
				// 只要不是中文，都切换为英文输入法（包括英文、数字、标点符号等）
				vscode.window.setStatusBarMessage(`前一个字符不是中文: "${result.char}" - 正在切换输入法为英文...`, 2000);
				// 切换输入法为英文
				switchToEnglishInput();
			}
		}
	});

	// 将输出通道添加到订阅中，确保在扩展停用时清理
	context.subscriptions.push(
		disposable, 
		getCursorPositionDisposable, 
		getInputMethodStatusDisposable, 
		showLogDisposable,
		selectionChangeDisposable,
		{ dispose: () => { if (outputChannel) { outputChannel.dispose(); } } }
	);
}

// This method is called when your extension is deactivated
export function deactivate() {
	// 清理输出通道
	if (outputChannel) {
		outputChannel.dispose();
	}
}
