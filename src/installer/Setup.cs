using System;
using System.IO;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Threading;
using System.Windows.Automation;
using System.Windows.Markup;
using System.Windows.Media.Imaging;
using Forms = System.Windows.Forms;

sealed class Setup {
    readonly Window window;
    readonly TextBox folder;
    readonly TextBlock status;
    readonly Button action, uninstall, browse, language;
    bool uk, busy, done;
    Operation operation;
    readonly DispatcherTimer flash = new DispatcherTimer { Interval = TimeSpan.FromSeconds(3) };
    readonly Brush normalButton, normalText;
    readonly Brush error = new SolidColorBrush(Color.FromRgb(185, 28, 46));
    string T(string english, string ukrainian) { return uk ? ukrainian : english; }
    TControl Find<TControl>(string name) { return (TControl)window.FindName(name); }

    Setup() {
        var assembly = Assembly.GetExecutingAssembly();
        using (var stream = assembly.GetManifestResourceStream("layout"))
            window = (Window)XamlReader.Load(stream);
        using (var stream = assembly.GetManifestResourceStream("logo")) {
            var frames = new IconBitmapDecoder(stream, BitmapCreateOptions.PreservePixelFormat, BitmapCacheOption.OnLoad).Frames;
            window.Icon = frames[3];
            Find<Image>("Logo").Source = frames[frames.Count - 1];
        }
        folder = Find<TextBox>("Folder");
        folder.Text = Installer.Official;
        status = Find<TextBlock>("Status");
        action = Find<Button>("Action");
        uninstall = Find<Button>("Uninstall");
        normalButton = action.Background;
        normalText = status.Foreground;
        flash.Tick += delegate { ResetButton(); };
        browse = Find<Button>("Browse");
        language = Find<Button>("Language");
        Find<Grid>("Header").MouseLeftButtonDown += delegate { window.DragMove(); };
        Find<Button>("Exit").Click += delegate { window.Close(); };
        window.Closing += (sender, e) => e.Cancel = busy;
        browse.Click += Browse;
        action.Click += Apply;
        uninstall.Click += Apply;
        language.Click += delegate { uk = !uk; Translate(); };
        Translate();
    }

    void Translate() {
        language.Content = T("Українська", "English");
        AutomationProperties.SetName(Find<Button>("Exit"), T("Close", "Закрити"));
        Find<TextBlock>("Subtitle").Text = T("Voice typing for T3 Code", "Диктування для T3 Code");
        Find<TextBlock>("Label").Text = T("T3 Code folder", "Папка T3 Code");
        AutomationProperties.SetName(folder, Find<TextBlock>("Label").Text);
        browse.Content = T("Browse", "Вибрати");
        uninstall.Content = T("Uninstall", "Видалити");
        Find<TextBlock>("Notice").Text = T("Independent project, not affiliated with OpenAI or T3 Code", "Незалежний проєкт, не пов’язаний з OpenAI чи T3 Code");
        CheckFolder();
    }

    void Browse(object sender, RoutedEventArgs e) {
        using (var dialog = new Forms.FolderBrowserDialog { SelectedPath = folder.Text, ShowNewFolderButton = false }) {
            if (dialog.ShowDialog() != Forms.DialogResult.OK) return;
            folder.Text = dialog.SelectedPath;
            CheckFolder();
        }
    }

    void ResetButton() {
        flash.Stop();
        action.Background = normalButton;
    }

    void Report(string message) {
        status.Foreground = action.Background = error;
        status.Text = message;
        MessageBox.Show(window, message, window.Title, MessageBoxButton.OK, MessageBoxImage.Error);
        flash.Start();
    }

    void CheckFolder() {
        ResetButton();
        uninstall.Visibility = Visibility.Collapsed;
        status.Foreground = normalText;
        if (done) {
            action.Content = T("Close", "Закрити");
            action.IsEnabled = true;
            status.Text = operation == Operation.Uninstall
                ? T("Codex Dictation uninstalled", "Codex Dictation видалено")
                : (operation == Operation.Update ? T("Updated", "Оновлено") : T("Installed", "Встановлено"))
                  + T("\nRun setup again to uninstall Codex Dictation", "\nЩоб видалити Codex Dictation, запусти інсталятор ще раз");
            return;
        }
        action.IsEnabled = false;
        action.Content = T("Install", "Встановити");
        try {
            Target target;
            operation = Installer.Inspect(folder.Text, out target);
            switch (operation) {
                case Operation.Update:
                    uninstall.Visibility = Visibility.Visible;
                    uninstall.IsEnabled = true;
                    action.Content = T("Update", "Оновити");
                    status.Text = T("A new version of Codex Dictation is available", "Доступна нова версія Codex Dictation");
                    break;
                case Operation.Uninstall:
                    action.Content = T("Uninstall", "Видалити");
                    status.Text = T("Codex Dictation is installed", "Codex Dictation встановлено");
                    break;
                default:
                    status.Text = T("T3 Code " + target.Version + " found", "Знайдено T3 Code " + target.Version) + T("\nSetup backs up and modifies server.asar", "\nІнсталятор збереже копію server.asar і змінить цей файл");
                    break;
            }
            action.IsEnabled = true;
        } catch (SetupError e) { status.Text = T(e.Message, e.Uk); }
          catch (IOException) { status.Text = T("Select the folder containing T3 Code", "Вибери папку, де встановлено T3 Code"); }
          catch (UnauthorizedAccessException) { status.Text = T("Can’t access this folder", "Немає доступу до папки"); }
    }

    async void Apply(object sender, RoutedEventArgs e) {
        if (busy) return;
        if (done) { window.Close(); return; }
        ResetButton();
        status.Foreground = normalText;
        Operation requested = sender == uninstall ? Operation.Uninstall : operation;
        bool restore = requested == Operation.Uninstall;
        if (restore && MessageBox.Show(window, T("Switch to another voice provider before uninstalling\nUninstall Codex Dictation?", "Спочатку вибери інший спосіб диктування у Voice\nВидалити Codex Dictation?"), window.Title, MessageBoxButton.YesNo, MessageBoxImage.Question, MessageBoxResult.No) != MessageBoxResult.Yes) return;
        string target = folder.Text;
        busy = true;
        action.IsEnabled = uninstall.IsEnabled = browse.IsEnabled = language.IsEnabled = false;
        status.Text = T("Checking files", "Перевіряємо файли");
        try {
            await Task.Run(() => Installer.Apply(target, requested));
            operation = requested;
            done = true;
            CheckFolder();
        } catch (SetupError ex) {
            CheckFolder();
            Report(T(ex.Message, ex.Uk));
        } catch (Exception) {
            CheckFolder();
            Report(T("Close T3 Code and check folder permissions", "Закрий T3 Code і перевір доступ до папки"));
        } finally {
            busy = false;
            browse.IsEnabled = !done;
            language.IsEnabled = true;
        }
    }
    [STAThread] static void Main() {
        var app = new Application();
        app.Run(new Setup().window);
    }
}

sealed class SetupError : IOException {
    public readonly string Uk;
    public SetupError(string en, string uk) : base(en) { Uk = uk; }
}
