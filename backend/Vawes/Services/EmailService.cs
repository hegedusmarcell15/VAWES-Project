using MailKit;
using MailKit.Net.Smtp;
using MailKit.Security;
using MimeKit;

namespace Vawes.Services;

public sealed class EmailService(IConfiguration configuration, ILogger<EmailService> logger) : IEmailSender
{
    public Task SendPasswordResetEmailAsync(
        string recipient,
        string resetUrl,
        CancellationToken cancellationToken) =>
        SendAsync(recipient, "Reset your VAWES password", $"""
            Hello,

            We received a request to reset your VAWES password.

            Use the link below to choose a new password:

            {resetUrl}

            This link expires in 30 minutes and can only be used once.

            If you did not request this, you can safely ignore this email.

            VAWES Team
            """, cancellationToken);

    public async Task SendConfirmationCodeAsync(
        string recipient,
        string code,
        CancellationToken cancellationToken)
    {
        // Test stack only: there is no mail server there, so the code goes to the log instead.
        if (configuration.GetValue<bool>("Email:LogCodes"))
        {
            logger.LogWarning("Confirmation code for {Recipient}: {Code}", recipient, code);
            return;
        }

        await SendAsync(recipient, $"Your VAWES code: {code}", $"""
            Hello,

            Welcome to VAWES! Type this code to confirm your email address:

            {code}

            The code expires in 15 minutes. If you did not sign up for VAWES, you can safely ignore this email;
            the account will be removed in 24 hours.

            VAWES Team
            """, cancellationToken);
    }

    private async Task SendAsync(string recipient, string subject, string body, CancellationToken cancellationToken)
    {
        var smtpHost = configuration["Email:SmtpHost"]
            ?? throw new InvalidOperationException("SMTP host is not configured.");

        var smtpPort = configuration.GetValue<int>("Email:SmtpPort");
        var username = configuration["Email:Username"]
            ?? throw new InvalidOperationException("SMTP username is not configured.");

        var password = configuration["Email:Password"]
            ?? throw new InvalidOperationException("SMTP password is not configured.");

        var fromAddress = configuration["Email:FromAddress"]
            ?? throw new InvalidOperationException("Email sender is not configured.");

        var fromName = configuration["Email:FromName"] ?? "VAWES";

        var message = new MimeMessage();
        message.From.Add(new MailboxAddress(fromName, fromAddress));
        message.To.Add(MailboxAddress.Parse(recipient));
        message.Subject = subject;
        message.Body = new TextPart("plain") { Text = body };

        var useStartTls = configuration.GetValue<bool?>("Email:UseStartTls") ?? true;
        var socketOptions = useStartTls
            ? SecureSocketOptions.StartTls
            : SecureSocketOptions.Auto;

        using var client = new SmtpClient();

        await client.ConnectAsync(
            smtpHost,
            smtpPort,
            socketOptions,
            cancellationToken);

        await client.AuthenticateAsync(
            username,
            password,
            cancellationToken);

        await client.SendAsync(
            FormatOptions.Default,
            message,
            new MailboxAddress(fromName, fromAddress),
            new[] { MailboxAddress.Parse(recipient) },
            cancellationToken);
        await client.DisconnectAsync(true, cancellationToken);
    }
}
