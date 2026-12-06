// base64 so quotes/$/backticks in user code or input can't break out of the shell string
const b64 = (s: string) => Buffer.from(s).toString("base64");

export const commands = {
    python: function (code: string, input: string) {
        const runCommand = `echo '${b64(code)}' | base64 -d > code.py && echo '${b64(input)}' | base64 -d > input.txt && python3 code.py < input.txt`;
        return ['/bin/bash', '-c', runCommand];
        // this line says that inside the bin/bash we are going to excute the incoming command
        // -c indicates that we are going to pass the command as a string
        // runCommand is a string that contains the command that we want to execute
    },
    cpp: function (code: string, input: string) {
        const runCommand = `mkdir app && cd app && echo '${b64(code)}' | base64 -d > code.cpp && echo '${b64(input)}' | base64 -d > input.txt && g++ code.cpp -o code && ./code < input.txt`;
        return ['/bin/bash', '-c', runCommand];
    }
}
