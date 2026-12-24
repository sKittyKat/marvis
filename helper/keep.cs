// Runs a program for as long as Marvis runs. A local model fills the graphics
// card, so it must never stay behind, not even when Marvis crashes or is ended
// in Task Manager. Windows ends everything in this job once this program is gone.
using System;
using System.Diagnostics;
using System.Linq;
using System.Runtime.InteropServices;
using System.Threading;

static class Keep
{
    [StructLayout(LayoutKind.Sequential)]
    struct Limits
    {
        public long ProcessTime, JobTime;
        public uint Flags;
        public UIntPtr Smallest, Largest;
        public uint Processes;
        public UIntPtr Affinity;
        public uint Priority, Scheduling;
        public ulong Reads, Writes, Others, Read, Written, Other;
        public UIntPtr ProcessMemory, JobMemory, ProcessPeak, JobPeak;
    }
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)]
    static extern IntPtr CreateJobObject(IntPtr security, string name);
    [DllImport("kernel32.dll")]
    static extern bool SetInformationJobObject(IntPtr job, int kind, ref Limits limits, int size);
    [DllImport("kernel32.dll")]
    static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    [DllImport("kernel32.dll")]
    static extern IntPtr GetCurrentProcess();

    static int Main(string[] args)
    {
        if (args.Length == 0) return 2;
        var job = CreateJobObject(IntPtr.Zero, null);
        var limits = new Limits { Flags = 0x2000 };
        if (job == IntPtr.Zero || !SetInformationJobObject(job, 9, ref limits, Marshal.SizeOf(limits)) || !AssignProcessToJobObject(job, GetCurrentProcess())) return 3;
        var rest = string.Join(" ", args.Skip(1).Select(one => "\"" + one.Replace("\"", "\\\"") + "\""));
        var child = Process.Start(new ProcessStartInfo(args[0], rest) { UseShellExecute = false, CreateNoWindow = true });
        // Marvis holds the other end of this pipe. It closes when Marvis does.
        new Thread(() =>
        {
            var some = new byte[64];
            try { using (var input = Console.OpenStandardInput()) while (input.Read(some, 0, some.Length) > 0) { } }
            catch (Exception) { }
            Environment.Exit(0);
        }) { IsBackground = true }.Start();
        child.WaitForExit();
        return child.ExitCode;
    }
}
