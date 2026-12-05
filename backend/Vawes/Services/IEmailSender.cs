namespace Vawes.Services;

/// <summary>Sends the account emails. EmailService does it over SMTP; tests swap in a fake.</summary>
public interface IEmailSender
{
    Task SendPasswordResetEmailAsync(string recipient, string resetUrl, CancellationToken cancellationToken);

    Task SendConfirmationCodeAsync(string recipient, string code, CancellationToken cancellationToken);
}
