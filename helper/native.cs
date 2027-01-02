// Windows' own voices. Each was recorded from somebody who grew up with the
// language, so lessons use them for its words. Says what it reads, line by line,
// as sound, and knows nothing else. It ends when nobody writes to it any more.
//   in:  number <tab> language <tab> speed <tab> what to say, as SSML in base64
//   out: number, length (4 bytes each), then that much WAV, or nothing if it failed.
//   At first, with the number 0, the languages that there are voices for.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;
using System.Threading;
using Windows.Foundation;
using Windows.Media.SpeechSynthesis;
using Windows.Storage.Streams;

static class Native
{
    static readonly Stream Out = Console.OpenStandardOutput();

    static void Send(int number, byte[] data)
    {
        Out.Write(BitConverter.GetBytes(number), 0, 4);
        Out.Write(BitConverter.GetBytes(data.Length), 0, 4);
        Out.Write(data, 0, data.Length);
        Out.Flush();
    }

    // The teacher is a he, so a man's voice comes first.
    static VoiceInformation For(string language)
    {
        return SpeechSynthesizer.AllVoices.Where(one => one.Language.StartsWith(language + "-", StringComparison.OrdinalIgnoreCase)).OrderBy(one => one.Gender == VoiceGender.Male ? 0 : 1).FirstOrDefault();
    }

    static void Wait(IAsyncInfo work)
    {
        while (work.Status == AsyncStatus.Started) Thread.Sleep(1);
    }

    static byte[] Say(SpeechSynthesizer voice, string language, double speed, string words)
    {
        var who = For(language);
        if (who == null) return new byte[0];
        voice.Voice = who;
        voice.Options.SpeakingRate = Math.Max(0.5, Math.Min(2, speed));
        var ssml = "<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='" + who.Language + "'>" + words + "</speak>";
        var making = voice.SynthesizeSsmlToStreamAsync(ssml);
        Wait(making);
        using (var sound = making.GetResults())
        using (var reader = new DataReader(sound.GetInputStreamAt(0)))
        {
            var loading = reader.LoadAsync((uint)sound.Size);
            Wait(loading);
            var all = new byte[loading.GetResults()];
            reader.ReadBytes(all);
            return all;
        }
    }

    static void Main()
    {
        var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
        using (var voice = new SpeechSynthesizer())
        {
            Send(0, Encoding.UTF8.GetBytes(string.Join(" ", SpeechSynthesizer.AllVoices.Select(one => one.Language.Split('-')[0].ToLowerInvariant()).Distinct())));
            for (string line; (line = input.ReadLine()) != null; )
            {
                var part = line.Split('\t');
                int number;
                if (part.Length != 4 || !int.TryParse(part[0], out number)) continue;
                try { Send(number, Say(voice, part[1], double.Parse(part[2], CultureInfo.InvariantCulture), Encoding.UTF8.GetString(Convert.FromBase64String(part[3])))); }
                catch (Exception) { Send(number, new byte[0]); }
            }
        }
    }
}
