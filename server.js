import express from 'express';
import cors from 'cors';
import { v4 as uuidv4 } from 'uuid';
import { exec } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());

// Ensure temp directory exists in project root for easier permission handling on Windows
const TEMP_BASE = path.join(__dirname, 'temp_exec');
if (!fs.existsSync(TEMP_BASE)) {
    fs.mkdirSync(TEMP_BASE);
}

// Language Configuration
const RUNTIMES = {
    'c': {
        image: 'gcc:latest',
        filename: 'main.c',
        compile: 'gcc main.c -o main.out 2> compile_error.txt',
        execute: 'timeout 2s ./main.out < input.txt'
    },
    'cpp': {
        image: 'gcc:latest',
        filename: 'main.cpp',
        compile: 'g++ main.cpp -o main.out 2> compile_error.txt',
        execute: 'timeout 2s ./main.out < input.txt'
    },
    'python': {
        image: 'python:3.10-slim',
        filename: 'main.py',
        compile: null, // Interpreted
        execute: 'timeout 2s python3 main.py < input.txt'
    },
    'java': {
        image: 'openjdk:17-jdk-slim',
        filename: 'Main.java',
        compile: 'javac Main.java 2> compile_error.txt',
        execute: 'timeout 2s java Main < input.txt'
    }
};

app.post('/execute', async (req, res) => {
    const { language, code, input } = req.body;

    if (!RUNTIMES[language]) {
        return res.status(400).json({ error: 'Unsupported language' });
    }

    const runtime = RUNTIMES[language];
    const execId = uuidv4();
    const workDir = path.join(TEMP_BASE, execId);

    try {
        // 1. Setup Environment
        fs.mkdirSync(workDir);
        fs.writeFileSync(path.join(workDir, runtime.filename), code);
        fs.writeFileSync(path.join(workDir, 'input.txt'), input || '');

        console.log(`[${execId}] Starting execution for ${language}...`);

        // 2. Construct Docker Command
        // We use absolute path for volume mount. On Windows, docker usually accepts "C:\Users\..."
        // but we need to be careful. Node's path.join returns backslashes on Windows.
        // Docker for Windows typically handles standard Windows paths in -v.

        const hostPath = workDir;

        let cmdScript = '';
        if (runtime.compile) {
            // Compile -> Run
            // We capture stdout to stdout.txt and stderr to stderr.txt
            cmdScript = `${runtime.compile} && ${runtime.execute} > stdout.txt 2> stderr.txt`;
        } else {
            // Run only
            cmdScript = `${runtime.execute} > stdout.txt 2> stderr.txt`;
        }

        // We wrap the command in /bin/bash -c
        const dockerCmd = `docker run --rm --network=none --cpus=0.5 --memory=256m -v "${hostPath}:/app" -w /app ${runtime.image} /bin/bash -c "${cmdScript}"`;

        console.log("Docker Command:", dockerCmd);

        // 3. Execute
        let dockerExitCode = 0;
        let dockerStderr = '';

        await new Promise((resolve, reject) => {
            exec(dockerCmd, (error, stdout, stderr) => {
                if (error) {
                    console.error("Docker Execution Error:", error.message);
                    dockerExitCode = error.code || 1;
                }
                if (stderr) {
                    console.error("Docker Stderr:", stderr);
                    dockerStderr = stderr;
                }
                resolve();
            });
        });

        try {
            console.log("Files in workdir:", fs.readdirSync(workDir));
        } catch (e) { console.error(e); }

        // 4. Analysis
        const result = {
            run: {
                stdout: '',
                stderr: '',
                code: 0
            }
        };

        const compileErrorPath = path.join(workDir, 'compile_error.txt');
        const stdoutPath = path.join(workDir, 'stdout.txt');
        const stderrPath = path.join(workDir, 'stderr.txt');

        let internalOutputFound = false;

        // Check for compilation error first
        if (fs.existsSync(compileErrorPath)) {
            const compileErr = fs.readFileSync(compileErrorPath, 'utf-8');
            if (compileErr && compileErr.trim().length > 0) {
                result.run.stderr = compileErr;
                result.run.code = 1; // Compilation failed
                internalOutputFound = true;
            }
        }

        // Check stdout
        if (fs.existsSync(stdoutPath)) {
            result.run.stdout = fs.readFileSync(stdoutPath, 'utf-8');
            internalOutputFound = true;
        }

        // Check runtime stderr
        if (fs.existsSync(stderrPath)) {
            const runtimeErr = fs.readFileSync(stderrPath, 'utf-8');
            if (runtimeErr) {
                result.run.stderr += runtimeErr;
                result.run.code = result.run.code === 0 ? 1 : result.run.code;
                internalOutputFound = true;
            }
        }

        // Fallback: Docker infrastructure error
        if (!internalOutputFound && dockerExitCode !== 0) {
            result.run.stderr = dockerStderr || ("Docker Execution Failed (Exit Code: " + dockerExitCode + ").\nPossible check: Do you have the necessary Docker images installed? (e.g. gcc:latest)");
            result.run.code = dockerExitCode;
        }

        console.log(`[${execId}] Completed.`);
        res.json(result);

    } catch (err) {
        console.error("Server Error:", err);
        res.status(500).json({ error: err.message });
    } finally {
        // 5. Cleanup
        try {
            // Interactive/local: maybe keep it for a second to debug?
            // Prompt says: "How container and temporary directory are destroyed"
            // We should destroy it.
            // fs.rmSync(workDir, { recursive: true, force: true });

            // On Windows, sometimes file locking prevents immediate deletion if Docker is slow releasing.
            // verification: set timeout
            setTimeout(() => {
                if (fs.existsSync(workDir)) fs.rmSync(workDir, { recursive: true, force: true });
            }, 1000);
        } catch (cleanupErr) {
            console.error("Cleanup Error:", cleanupErr);
        }
    }
});

app.listen(PORT, () => {
    console.log(`Stealth IDE Backend running on http://localhost:${PORT}`);
    console.log(`Docker execution engine ready.`);
});
