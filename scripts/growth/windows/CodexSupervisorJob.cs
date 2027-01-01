using System;
using System.ComponentModel;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

namespace PersianToolbox.AgentLoop
{
    public static class SupervisorJob
    {
        private const uint LimitActiveProcess = 0x00000008;
        private const uint LimitProcessMemory = 0x00000100;
        private const uint LimitJobMemory = 0x00000200;
        private const uint KillOnJobClose = 0x00002000;
        private const uint RequiredFlags = KillOnJobClose | LimitActiveProcess | LimitProcessMemory | LimitJobMemory;
        private const int ExtendedLimitInformation = 9;
        private const int BasicAccountingInformation = 1;

        // Keep this non-inheritable handle alive for the supervisor's entire process.
        // Closing the last handle ends the job, including inherited children.
        private static SafeFileHandle activeJob;

        public static void Attach()
        {
            if (activeJob != null)
                throw new InvalidOperationException("Supervisor already owns a job.");

            var job = CreateJobObject(IntPtr.Zero, null);
            try
            {
                if (job.IsInvalid)
                    throw new Win32Exception(Marshal.GetLastWin32Error());

                var limits = new ExtendedLimits
                {
                    Basic = new BasicLimits
                    {
                        Flags = RequiredFlags,
                        ActiveProcesses = 32
                    },
                    ProcessMemory = new UIntPtr(1UL << 30),
                    JobMemory = new UIntPtr(2UL << 30)
                };
                if (!SetInformationJobObject(
                    job, ExtendedLimitInformation, ref limits, (uint)Marshal.SizeOf<ExtendedLimits>()))
                    throw new Win32Exception(Marshal.GetLastWin32Error());

                if (!QueryInformationJobObject(
                    job, ExtendedLimitInformation, out var effective, (uint)Marshal.SizeOf<ExtendedLimits>(), IntPtr.Zero))
                    throw new Win32Exception(Marshal.GetLastWin32Error());

                if (effective.Basic.Flags != RequiredFlags ||
                    effective.Basic.ActiveProcesses != limits.Basic.ActiveProcesses ||
                    effective.ProcessMemory != limits.ProcessMemory ||
                    effective.JobMemory != limits.JobMemory)
                    throw new InvalidOperationException("Windows did not apply the required supervisor limits.");

                if (!AssignProcessToJobObject(job, GetCurrentProcess()))
                    throw new Win32Exception(Marshal.GetLastWin32Error());

                activeJob = job;
            }
            finally
            {
                if (activeJob != job)
                    job.Dispose();
            }
        }

        public static bool IsIdle()
        {
            if (activeJob == null)
                throw new InvalidOperationException("Supervisor does not own a job.");
            if (!QueryBasicAccounting(activeJob, BasicAccountingInformation,
                out var accounting, (uint)Marshal.SizeOf<BasicAccounting>(), IntPtr.Zero))
                throw new Win32Exception(Marshal.GetLastWin32Error());
            return accounting.ActiveProcesses == 1;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct BasicAccounting
        {
            public long TotalUserTime;
            public long TotalKernelTime;
            public long CurrentPeriodUserTime;
            public long CurrentPeriodKernelTime;
            public uint TotalPageFaults;
            public uint TotalProcesses;
            public uint ActiveProcesses;
            public uint TotalTerminatedProcesses;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct BasicLimits
        {
            public long PerProcessUserTime;
            public long PerJobUserTime;
            public uint Flags;
            public UIntPtr MinimumWorkingSet;
            public UIntPtr MaximumWorkingSet;
            public uint ActiveProcesses;
            public UIntPtr Affinity;
            public uint PriorityClass;
            public uint SchedulingClass;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct IoCounters
        {
            public ulong ReadOperations;
            public ulong WriteOperations;
            public ulong OtherOperations;
            public ulong ReadBytes;
            public ulong WriteBytes;
            public ulong OtherBytes;
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct ExtendedLimits
        {
            public BasicLimits Basic;
            public IoCounters Io;
            public UIntPtr ProcessMemory;
            public UIntPtr JobMemory;
            public UIntPtr PeakProcessMemory;
            public UIntPtr PeakJobMemory;
        }

        [DllImport("kernel32.dll", EntryPoint = "CreateJobObjectW", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern SafeFileHandle CreateJobObject(IntPtr attributes, string name);

        [DllImport("kernel32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool SetInformationJobObject(
            SafeFileHandle job, int infoClass, ref ExtendedLimits limits, uint length);

        [DllImport("kernel32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool QueryInformationJobObject(
            SafeFileHandle job, int infoClass, out ExtendedLimits limits, uint length, IntPtr returnedLength);

        [DllImport("kernel32.dll", EntryPoint = "QueryInformationJobObject", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool QueryBasicAccounting(
            SafeFileHandle job, int infoClass, out BasicAccounting accounting, uint length, IntPtr returnedLength);

        [DllImport("kernel32.dll", SetLastError = true)]
        [return: MarshalAs(UnmanagedType.Bool)]
        private static extern bool AssignProcessToJobObject(SafeFileHandle job, IntPtr process);

        [DllImport("kernel32.dll")]
        private static extern IntPtr GetCurrentProcess();
    }
}
