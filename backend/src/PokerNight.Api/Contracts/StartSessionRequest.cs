using System.ComponentModel.DataAnnotations;

namespace PokerNight.Api.Contracts;

public record StartSessionRequest
(
    [Required, MinLength(2)] Guid[] PlayerIds,
    [MaxLength(50)] string? Name,
    [Range(typeof(decimal), "10", "10000"), Cents] decimal? BuyInAmount,
    [Range(0, 50)] int? MaxRefills,
    [AllowedValues("UYU", "USD", null)] string? Currency,
    bool UnlimitedRefills = false
) : IValidatableObject
{
    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (PlayerIds is not null && PlayerIds.Distinct().Count() < 2)
            yield return new ValidationResult("A session needs at least 2 different players", [nameof(PlayerIds)]);

        if (UnlimitedRefills && MaxRefills is not null)
            yield return new ValidationResult("UnlimitedRefills can't be combined with MaxRefills", [nameof(UnlimitedRefills)]);
    }
}
